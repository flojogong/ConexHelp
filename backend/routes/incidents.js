const express = require("express");
const crypto = require("node:crypto");
const repo = require("../services/repository");
const HttpError = require("../utils/HttpError");
const { allowRoles } = require("../middleware/auth");
const router = express.Router();
const staffRoles = ["technician","supportManager","administrator"];
const managerRoles = ["supportManager","administrator"];
const allRoles = ["employee","technician","supportManager","administrator"];
const normalize = (value) => String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const cleanText = (value, max = 2000) => {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g," ").replace(/<[^>]*>/g,"").trim().slice(0,max);
};
function visibleToUser(ticket, user) {
  if (user.role === "administrator" || user.role === "supportManager") return true;
  if (user.role === "technician") {
    const assignedToMe = ticket.assignedTechnicianId === user.technicianId || ticket.assignedWorkerId === user.workerId;
    const availableToClaim = !ticket.assignedTechnicianId && !ticket.assignedWorkerId && !["resolved", "closed"].includes(ticket.statusId);
    return assignedToMe || availableToClaim;
  }
  return ticket.requesterId === user.sub || ticket.requesterWorkerId === user.workerId;
}
function filterForUser(items, user) { return items.filter((item) => visibleToUser(item,user)); }
async function ensureAssignedTechnician(req,id){
  if(req.user.role!=="technician")return;
  const incident=await repo.getById("incidents",id);
  if(!incident||(incident.assignedTechnicianId!==req.user.technicianId&&incident.assignedWorkerId!==req.user.workerId))throw new HttpError(404,"No se encontró una incidencia asignada a tu perfil.");
}
async function findTechnician(publicId){
  if(repo.isDemo())return repo.current().technicians.find(item=>item.id===publicId)||null;
  const workers=(await repo.list("workers")).filter(item=>item.role==="technician");
  const index=Number(String(publicId||"").replace("TEC-SQL-",""))-1;
  const worker=workers[index];
  return worker?{...worker,id:"TEC-SQL-"+String(index+1).padStart(3,"0"),name:worker.fullName}:null;
}
async function findTechnicianForUser(user){
  if(repo.isDemo())return repo.current().technicians.find(item=>item.workerId===user.workerId)||null;
  const workers=(await repo.list("workers")).filter(item=>item.role==="technician");
  const index=workers.findIndex(item=>item.id===user.workerId);
  return index<0?null:{...workers[index],id:"TEC-SQL-"+String(index+1).padStart(3,"0"),name:workers[index].fullName};
}
async function getIncidentValidationData(){
  if(repo.isDemo()){
    const data=repo.current();
    return {departments:data.departments,workers:data.workers,users:data.users,assets:data.assets,channels:data.catalogs.channels,categories:data.catalogs.categories,priorities:data.catalogs.priorities,supportLevels:data.supportLevels,sla:data.sla};
  }
  const names=["departments","workers","users","assets","channels","categories","priorities","supportLevels","sla"];
  const values=await Promise.all(names.map(name=>repo.list(name)));
  return Object.fromEntries(names.map((name,index)=>[name,values[index]]));
}
async function assertTechnicianAvailable(technician,incidentId=null){
  const alreadyAssigned=incidentId&&(await repo.getById("incidents",incidentId))?.assignedWorkerId===technician.workerId;
  const active=(await repo.list("incidents")).filter(item=>item.assignedWorkerId===technician.workerId&&!['closed','resolved'].includes(item.statusId));
  if(technician.status!=="active"||(!alreadyAssigned&&technician.availability!=="available")||(!alreadyAssigned&&active.length>=Number(technician.maxConcurrentTickets||0)))
    throw new HttpError(409,"El técnico no está disponible o ya alcanzó su capacidad de incidencias.");
}
async function getFrontendStore(user) {
  const data=repo.isDemo()?structuredClone(repo.current()):repo.getSeed();
  if(!repo.isDemo()){
    const names=["departments","workers","users","assets","articles","incidents","notifications","automationRuns","roles","specialties","supportLevels","sla","ratings","auditLog","incidentHistory","comments","channels","categories","priorities","incidentStatuses"];
    const values=await Promise.all(names.map((name)=>repo.list(name)));
    names.forEach((name,index)=>{data[name]=values[index];});
    data.catalogs={...data.catalogs,channels:data.channels,categories:data.categories,priorities:data.priorities,statuses:data.incidentStatuses};
    data.technicians=data.workers.filter((worker)=>worker.role==="technician").map((worker,index)=>({
      ...worker,id:"TEC-SQL-"+String(index+1).padStart(3,"0"),name:worker.fullName,
      team:(worker.specialtyIds||[]).map((sid)=>data.specialties.find((x)=>x.id===sid)?.name||sid).join(" · ")
    }));
    const techByWorker=new Map(data.technicians.map((item)=>[item.workerId,item.id]));
    data.incidents=data.incidents.map((item)=>({
      ...item,requesterId:data.workers.find((worker)=>worker.id===item.requesterWorkerId)?.userId||item.requesterWorkerId,
      assignedTechnicianId:techByWorker.get(item.assignedWorkerId)||null,
      observations:data.incidentHistory.filter((entry)=>entry.incidentId===item.id).map((entry)=>({...entry,authorId:entry.userId,authorRole:entry.authorRole||data.users.find((account)=>account.id===entry.userId)?.role||"unknown",kind:entry.action,text:entry.oldValue&&entry.newValue?`Estado cambiado de ${entry.oldValue} a ${entry.newValue}.`:entry.action})),
      comments:data.comments.filter((entry)=>entry.incidentId===item.id),
      category:data.catalogs.categories.find((x)=>x.id===item.categoryId)?.name||item.categoryId,
      resolution:item.resolutionText?{text:item.resolutionText,recordedAt:item.resolutionAt,recordedById:item.resolvedByWorkerId}:null
    }));
    data.incidentHistory=[];
    data.comments=[];
  }
  data.incidents=filterForUser(data.incidents,user);
  if(user.role==="technician")data.technicians=data.technicians.filter((tech)=>tech.workerId===user.workerId);
  if(user.role==="employee"){
    const assignedIds=new Set(data.incidents.map((incident)=>incident.assignedTechnicianId).filter(Boolean));
    data.technicians=data.technicians.filter((tech)=>assignedIds.has(tech.id));
  }
  const relatedUsers=new Set(data.incidents.map((item)=>item.requesterId).filter(Boolean));
  relatedUsers.add(user.sub);
  data.technicians.forEach((tech)=>{if(tech.userId)relatedUsers.add(tech.userId);});
  data.incidents.forEach((incident)=>{
    (incident.observations||[]).forEach((item)=>{if(item.authorId)relatedUsers.add(item.authorId);});
    (incident.comments||[]).forEach((item)=>{if(item.userId)relatedUsers.add(item.userId);});
    if(incident.userConfirmation?.confirmedById)relatedUsers.add(incident.userConfirmation.confirmedById);
  });
  data.users=data.users.filter((item)=>relatedUsers.has(item.id)).map(({passwordHash,email,...safe})=>safe);
  data.workers=[];
  data.auditLog=[];
  data.automationRuns=[];
  data.ratings=[];
  data.notifications=(data.notifications||[]).filter((item)=>item.recipientId===user.sub);
  data.assets=user.role==="employee"?data.assets.filter((item)=>item.assignedWorkerId===user.workerId):[];
  data.articles=[];
  return data;
}
router.get("/", allowRoles(...allRoles), async (req,res,next) => {
  try { res.status(200).json(await getFrontendStore(req.user)); } catch(error) { next(error); }
});

router.get("/:id/historial",allowRoles(...allRoles),async(req,res,next)=>{
  try{
    const incident=await repo.getById("incidents",req.params.id);
    if(!incident||!visibleToUser(incident,req.user))throw new HttpError(404,"No se encontró la incidencia.");
    if(repo.isDemo())return res.json([...(incident.observations||[]),...(incident.comments||[])].sort((a,b)=>new Date(a.createdAt)-new Date(b.createdAt)));
    const [history,comments]=await Promise.all([repo.list("incidentHistory"),repo.list("comments")]);
    res.json([...history.filter(x=>x.incidentId===incident.id),...comments.filter(x=>x.incidentId===incident.id)].sort((a,b)=>new Date(a.createdAt)-new Date(b.createdAt)));
  }catch(error){next(error);}
});
router.get("/:id", allowRoles(...allRoles), async (req,res,next)=>{
  try {
    const incident=await repo.getById("incidents",req.params.id);
    if(!incident||!visibleToUser(incident,req.user)) throw new HttpError(404,"No se encontró la incidencia.");
    res.json(incident);
  } catch(error){next(error);}
});

router.post("/", allowRoles("employee","supportManager","administrator"), async (req,res,next)=>{
  try {
    const body=req.body||{};
    const required=["departamento","canal","categoria","prioridad","nivel","descripcion"];
    if(required.some((key)=>typeof body[key]!=="string"||!body[key].trim())) throw new HttpError(400,"Completa los campos obligatorios.");
    const base=await getIncidentValidationData();
    const department=base.departments.find(x=>x.id===body.departamento&&x.active!==false);
    if(!department||!base.channels.some((x)=>x.id===body.canal)||!base.categories.some((x)=>x.id===body.categoria)
      ||!base.priorities.some((x)=>x.id===body.prioridad)||!base.supportLevels.some((x)=>x.id===body.nivel)) throw new HttpError(400,"Una selección no existe o está inactiva en el catálogo.");
    let requesterWorkerId=req.user.workerId;
    if(managerRoles.includes(req.user.role)){
      if(typeof body.solicitanteId!=="string"||!body.solicitanteId.trim())throw new HttpError(400,"Selecciona el empleado solicitante.");
      requesterWorkerId=cleanText(body.solicitanteId,80);
    }
    if(!requesterWorkerId) throw new HttpError(400,"El perfil no está vinculado a un trabajador.");
    const subject=cleanText(body.asunto||body.subject||body.descripcion,180);
    const description=cleanText(body.descripcion,3000);
    if(!description) throw new HttpError(400,"Describe el problema.");
    const assetId=body.activoId||body.assetId||null;
    if(assetId&&!base.assets.some((x)=>x.id===assetId)) throw new HttpError(400,"El activo indicado no existe.");
    const chosenTechId=body.tecnico||null;
    let chosenTech=null;
    if(req.user.role==="employee"&&chosenTechId)throw new HttpError(403,"El equipo de soporte asigna las incidencias.");
    if(chosenTechId){chosenTech=await findTechnician(chosenTechId);if(!chosenTech)throw new HttpError(400,"El técnico indicado no existe.");await assertTechnicianAvailable(chosenTech);}
    const worker=base.workers.find((x)=>x.id===requesterWorkerId);
    if(!worker)throw new HttpError(400,"El usuario solicitante no existe.");
    const requesterAccount=base.users.find((x)=>x.workerId===requesterWorkerId);
    if(managerRoles.includes(req.user.role)&&(!requesterAccount||requesterAccount.role!=="employee"||requesterAccount.active===false||worker.status==="inactive"))throw new HttpError(400,"Selecciona una cuenta de empleado activa.");
    if(managerRoles.includes(req.user.role)&&body.departamento!==worker.departmentId)throw new HttpError(400,"El departamento debe coincidir con el del empleado solicitante.");
    const selectedSla=base.sla.find(x=>x.priorityId===body.prioridad);
    const data={requesterId:worker.userId||req.user.sub,requesterWorkerId,requesterName:worker.fullName||req.user.email,departmentId:body.departamento,
      channelId:body.canal,categoryId:body.categoria,priorityId:body.prioridad,supportLevelId:body.nivel,
      assignedTechnicianId:chosenTech?.id||null,assignedWorkerId:chosenTech?.workerId||null,
      statusId:"new",assetId,slaId:selectedSla?.id||null,slaTargetHours:selectedSla?.resolutionHours||24,subject,description,observations:[],comments:[]};
    const incident=await repo.insertIncident(data);
    await repo.audit(req.user.sub,"incident.create","incidents",incident.id);
    const supportLeads=(await repo.list("users")).filter(user=>["supportManager","administrator"].includes(user.role)&&user.active!==false);
    for(const lead of supportLeads)await repo.addNotification({id:"NOT-"+crypto.randomUUID(),type:incident.priorityId==="critical"?"critical":"new-incident",incidentId:incident.id,recipientId:lead.id,title:"Nueva incidencia "+incident.id,message:"Se ha registrado una nueva incidencia.",createdAt:new Date().toISOString(),readAt:null});
    res.status(201).json({message:"Incidencia creada.",incident});
  }catch(error){next(error);}
});

router.post("/:id/tomar",allowRoles("technician"),async(req,res,next)=>{
  try{
    const incident=await repo.getById("incidents",req.params.id);
    if(!incident||!["new","in-progress","waiting-user"].includes(incident.statusId))throw new HttpError(404,"No se encontró una incidencia abierta disponible.");
    if(incident.assignedTechnicianId||incident.assignedWorkerId)throw new HttpError(409,"Esta incidencia ya fue tomada o asignada a otro técnico.");
    const technician=await findTechnicianForUser(req.user);
    if(!technician)throw new HttpError(403,"Tu cuenta no está vinculada a un técnico activo.");
    await assertTechnicianAvailable(technician,incident.id);
    const claimed=await repo.claimIncident(incident.id,technician,req.user.sub);
    await repo.audit(req.user.sub,"incident.claim","incidents",claimed.id);
    const requesterId=claimed.requesterId||await repo.userIdForWorker(claimed.requesterWorkerId);
    if(requesterId)await repo.addNotification({id:"NOT-"+crypto.randomUUID(),type:"assignment",incidentId:claimed.id,recipientId:requesterId,title:"Técnico asignado "+claimed.id,message:"Un técnico comenzó a atender tu incidencia.",createdAt:new Date().toISOString(),readAt:null});
    res.json({incident:claimed,message:"Incidencia tomada y asignada a tu perfil."});
  }catch(error){next(error);}
});

router.patch("/:id/clasificacion",allowRoles(...staffRoles),async(req,res,next)=>{
  try{
    await ensureAssignedTechnician(req,req.params.id);
    const body=req.body||{}, fields={};
    const data=await getIncidentValidationData();
    if(body.categoryId){if(!data.categories.some(x=>x.id===body.categoryId))throw new HttpError(400,"Categoría no válida.");fields.categoryId=body.categoryId;}
    if(body.priorityId){if(!data.priorities.some(x=>x.id===body.priorityId))throw new HttpError(400,"Prioridad no válida.");fields.priorityId=body.priorityId;}
    if(body.supportLevelId){if(!data.supportLevels.some(x=>x.id===body.supportLevelId))throw new HttpError(400,"Nivel de soporte no válido.");fields.supportLevelId=body.supportLevelId;}
    const incident=await repo.updateIncident(req.params.id,fields,req.user.sub,"clasificacion",req.user.role);
    await repo.audit(req.user.sub,"incident.classify","incidents",incident.id);
    res.json({incident});
  }catch(error){next(error);}
});

router.patch("/:id/estado",allowRoles(...staffRoles),async(req,res,next)=>{
  try{
    await ensureAssignedTechnician(req,req.params.id);
    const statusId=req.body?.statusId;
    if(statusId==="closed")throw new HttpError(400,"El cierre se confirma desde el perfil empleado en la ruta de confirmación.");
    const statuses=repo.isDemo()?repo.current().catalogs.statuses:await repo.list("incidentStatuses");
    if(!statuses.some(x=>x.id===statusId))throw new HttpError(400,"Estado no válido.");
    const incident=await repo.updateIncident(req.params.id,{statusId,closedAt:statusId==="closed"?new Date().toISOString():null},req.user.sub,"cambio-estado",req.user.role);
    await repo.audit(req.user.sub,"incident.status","incidents",incident.id);
    const requesterUserId=incident.requesterId||await repo.userIdForWorker(incident.requesterWorkerId);
    if(requesterUserId)await repo.addNotification({id:"NOT-"+crypto.randomUUID(),type:["closed","resolved"].includes(statusId)?"resolution":"status-change",incidentId:incident.id,recipientId:requesterUserId,title:"Cambio de estado "+incident.id,message:"La incidencia cambió de estado.",createdAt:new Date().toISOString(),readAt:null});
    res.json({incident});
  }catch(error){next(error);}
});

router.post("/:id/asignacion",allowRoles(...managerRoles),async(req,res,next)=>{
  try{
    const target=await repo.getById("incidents",req.params.id);
    if(!target)throw new HttpError(404,"No se encontró la incidencia.");
    if(["resolved","closed"].includes(target.statusId))throw new HttpError(409,"No se reasignan incidencias resueltas o cerradas.");
    const technician=await findTechnician(req.body?.tecnicoId);
    if(!technician)throw new HttpError(400,"Selecciona un técnico válido.");
    await assertTechnicianAvailable(technician,req.params.id);
    const incident=await repo.updateIncident(req.params.id,{assignedTechnicianId:technician.id,assignedWorkerId:technician.workerId,supportLevelId:technician.supportLevelId},req.user.sub,"asignacion",req.user.role);
    await repo.audit(req.user.sub,"incident.assign","incidents",incident.id);
    await repo.addNotification({id:"NOT-"+crypto.randomUUID(),type:"assignment",incidentId:incident.id,recipientId:technician.userId,title:"Incidencia asignada "+incident.id,message:"Tienes una nueva incidencia asignada.",createdAt:new Date().toISOString(),readAt:null});
    res.json({incident});
  }catch(error){next(error);}
});

router.post("/:id/escalado",allowRoles(...staffRoles),async(req,res,next)=>{
  try{
    await ensureAssignedTechnician(req,req.params.id);
    const level=req.body?.nivel;
    const supportLevels=repo.isDemo()?repo.current().supportLevels:await repo.list("supportLevels");
    if(!supportLevels.some(x=>x.id===level))throw new HttpError(400,"Nivel de escalamiento no válido.");
    const currentIncident=await repo.getById("incidents",req.params.id);
    if(!currentIncident)throw new HttpError(404,"No se encontró la incidencia.");
    const currentLevel=Number(String(currentIncident.supportLevelId||"L1").replace("L","")),targetLevel=Number(String(level).replace("L",""));
    if(targetLevel<=currentLevel)throw new HttpError(400,"El escalamiento debe avanzar a un nivel superior.");
    const incident=await repo.updateIncident(req.params.id,{supportLevelId:level},req.user.sub,"escalamiento",req.user.role);
    await repo.audit(req.user.sub,"incident.escalate","incidents",incident.id);
    res.json({incident});
  }catch(error){next(error);}
});

router.patch("/:id/resolucion",allowRoles(...staffRoles),async(req,res,next)=>{
  try{
    await ensureAssignedTechnician(req,req.params.id);
    const text=cleanText(req.body?.resolution||req.body?.solucion,2000);
    if(!text)throw new HttpError(400,"Documenta la solución antes de resolver.");
    const incident=await repo.updateIncident(req.params.id,{resolutionText:text,resolutionAt:new Date().toISOString(),resolvedByWorkerId:req.user.workerId,statusId:"resolved"},req.user.sub,"resolucion",req.user.role);
    await repo.audit(req.user.sub,"incident.resolve","incidents",incident.id);
    const requesterId=incident.requesterId||await repo.userIdForWorker(incident.requesterWorkerId);
    if(requesterId)await repo.addNotification({id:"NOT-"+crypto.randomUUID(),type:"resolution",incidentId:incident.id,recipientId:requesterId,title:"Solución disponible "+incident.id,message:"Revisa la solución y confirma si el problema está resuelto.",createdAt:new Date().toISOString(),readAt:null});
    res.json({incident});
  }catch(e){next(e);}
});
router.post("/:id/confirmacion",allowRoles("employee"),async(req,res,next)=>{
  try{
    const incident=await repo.getById("incidents",req.params.id);
    if(!incident||!visibleToUser(incident,req.user))throw new HttpError(404,"No se encontró la incidencia.");
    if(incident.statusId!=="resolved")throw new HttpError(400,"Solo puedes confirmar una incidencia resuelta.");
    const confirmation=cleanText(req.body?.comentario||"",1000)||"Solución confirmada por la persona solicitante.";
    const comment=await repo.addComment(incident.id,req.user.sub,confirmation);
    const closed=await repo.updateIncident(incident.id,{statusId:"closed",closedAt:new Date().toISOString()},req.user.sub,"confirmacion-usuario",req.user.role);
    await repo.audit(req.user.sub,"incident.confirm","incidents",incident.id);
    res.json({incident:closed,comment,message:"Incidencia cerrada tras la confirmación del usuario."});
  }catch(e){next(e);}
});
router.post("/:id/comentarios",allowRoles(...allRoles),async(req,res,next)=>{
  try{
    const text=cleanText(req.body?.texto||req.body?.text,2000);
    if(!text)throw new HttpError(400,"Escribe un comentario.");
    const incident=await repo.getById("incidents",req.params.id);
    if(!incident||!visibleToUser(incident,req.user))throw new HttpError(404,"No se encontró la incidencia.");
    await ensureAssignedTechnician(req,incident.id);
    const comment=await repo.addComment(incident.id,req.user.sub,text);
    await repo.audit(req.user.sub,"incident.comment","incidents",incident.id);
    res.status(201).json({comment});
  }catch(error){next(error);}
});

router.post("/:id/valoraciones",allowRoles("employee"),async(req,res,next)=>{
  try{
    const incident=await repo.getById("incidents",req.params.id);
    if(!incident||!visibleToUser(incident,req.user)||!["resolved","closed"].includes(incident.statusId))throw new HttpError(400,"Solo puedes valorar una incidencia resuelta.");
    const score=Number(req.body?.score), comment=cleanText(req.body?.comment||"",1000);
    if(!Number.isInteger(score)||score<1||score>5)throw new HttpError(400,"La valoración debe ser de 1 a 5.");
    const rating={id:"VAL-"+crypto.randomUUID(),incidentId:incident.id,userId:req.user.sub,score,comment,createdAt:new Date().toISOString()};
    await repo.addRating(rating);await repo.audit(req.user.sub,"incident.rate","incidents",incident.id);
    res.status(201).json({rating});
  }catch(error){next(error);}
});

module.exports=router;











