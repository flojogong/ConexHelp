const express=require("express");
const crypto=require("node:crypto");
const repo=require("../services/repository");
const HttpError=require("../utils/HttpError");
const {allowRoles}=require("../middleware/auth");
const {hashPassword}=require("../utils/passwords");
const router=express.Router();
const manager=["supportManager","administrator"], admin=["administrator"];
const all=["employee","technician","supportManager","administrator"];
const clean=(value,max=500)=>typeof value==="string"?value.replace(/[\u0000-\u001f\u007f]/g," ").replace(/<[^>]*>/g,"").trim().slice(0,max):"";
const id=(prefix)=>prefix+"-"+crypto.randomUUID();
function incidentVisibleTo(user,incident){
  if(["supportManager","administrator"].includes(user.role))return true;
  if(user.role==="employee")return incident.requesterId===user.sub||incident.requesterWorkerId===user.workerId;
  if(user.role==="technician")return incident.assignedWorkerId===user.workerId||incident.assignedTechnicianId===user.technicianId||(!incident.assignedWorkerId&&!incident.assignedTechnicianId&&!['resolved','closed'].includes(incident.statusId));
  return false;
}

router.get("/catalogos",allowRoles(...all),async(req,res,next)=>{
  try{
    if(repo.isDemo()){const data=repo.current();return res.json({departments:data.departments,channels:data.catalogs.channels,categories:data.catalogs.categories,priorities:data.catalogs.priorities,statuses:data.catalogs.statuses,supportLevels:data.supportLevels,roles:data.roles,specialties:data.specialties});}
    const names=["departments","channels","categories","priorities","incidentStatuses","supportLevels","roles","specialties"];
    const values=await Promise.all(names.map(name=>repo.list(name)));
    const [departments,channels,categories,priorities,statuses,supportLevels,roles,specialties]=values;
    res.json({departments,channels,categories,priorities,statuses,supportLevels,roles,specialties});
  }
  catch(e){next(e);}
});
router.get("/tecnicos/disponibles",allowRoles(...manager),async(req,res,next)=>{
  try{let technicians=repo.isDemo()?repo.current().technicians:(await repo.list("workers")).filter(x=>x.role==="technician").map((x,index)=>({...x,id:"TEC-SQL-"+String(index+1).padStart(3,"0"),name:x.fullName,team:x.specialtyIds}));const incidents=await repo.list("incidents");const rows=technicians.map(tech=>{const assigned=incidents.filter(t=>(t.assignedTechnicianId===tech.id||t.assignedWorkerId===tech.workerId)&&!["closed","resolved"].includes(t.statusId)).length;return {id:tech.id,workerId:tech.workerId,userId:tech.userId,name:tech.name||tech.fullName,team:tech.team||tech.specialtyIds||[],departmentId:tech.departmentId,supportLevelId:tech.supportLevelId,specialtyIds:tech.specialtyIds||[],availability:tech.availability,status:tech.status,maxConcurrentTickets:tech.maxConcurrentTickets,currentLoad:assigned,available:tech.status==="active"&&tech.availability==="available"&&assigned<tech.maxConcurrentTickets};}).filter(x=>x.available);res.json(rows);}
  catch(e){next(e);}
});
router.get("/tecnicos/carga",allowRoles(...manager),async(req,res,next)=>{
  try{let technicians=repo.isDemo()?repo.current().technicians:(await repo.list("workers")).filter(x=>x.role==="technician").map((x,index)=>({...x,id:"TEC-SQL-"+String(index+1).padStart(3,"0"),name:x.fullName,team:x.specialtyIds}));const incidents=await repo.list("incidents");res.json(technicians.map(tech=>{const active=incidents.filter(t=>(t.assignedTechnicianId===tech.id||t.assignedWorkerId===tech.workerId)&&!["closed","resolved"].includes(t.statusId));return {id:tech.id,workerId:tech.workerId,userId:tech.userId,name:tech.name||tech.fullName,team:tech.team||tech.specialtyIds||[],departmentId:tech.departmentId,supportLevelId:tech.supportLevelId,availability:tech.availability,status:tech.status,currentLoad:active.length,capacity:tech.maxConcurrentTickets,loadPercent:tech.maxConcurrentTickets?Math.min(100,Math.round(active.length/tech.maxConcurrentTickets*100)):0,activeIncidentIds:active.map(t=>t.id)};}));}
  catch(e){next(e);}
});
router.get("/trabajadores/:id/certificaciones",allowRoles(...manager),async(req,res,next)=>{
  try{if(repo.isDemo()){const worker=await repo.getById("workers",req.params.id);if(!worker)throw new HttpError(404,"No se encontró el trabajador.");return res.json(worker.certifications||[]);}const db=require("../db/sqlServer");const result=await db.run("SELECT CertificationId AS id,Name AS name,Issuer AS issuer,IssuedAt AS issuedAt,ExpiresAt AS expiresAt,CredentialCode AS credentialCode FROM dbo.Certifications WHERE WorkerId=@id ORDER BY Name",{id:req.params.id});res.json(result.recordset);}
  catch(e){next(e);}
});
router.post("/trabajadores/:id/certificaciones",allowRoles(...admin),async(req,res,next)=>{
  try{const name=clean(req.body?.name,160),issuer=clean(req.body?.issuer,120);if(!name||!issuer)throw new HttpError(400,"Indica nombre y entidad certificadora.");const item={id:id("CERT"),name,issuer,issuedAt:req.body?.issuedAt||null,expiresAt:req.body?.expiresAt||null,credentialCode:clean(req.body?.credentialCode,100)};if(repo.isDemo()){const worker=await repo.getById("workers",req.params.id);if(!worker)throw new HttpError(404,"No se encontró el trabajador.");worker.certifications=worker.certifications||[];worker.certifications.push(item);}else{const db=require("../db/sqlServer");await db.run("INSERT dbo.Certifications(CertificationId,WorkerId,Name,Issuer,IssuedAt,ExpiresAt,CredentialCode) VALUES(@id,@workerId,@name,@issuer,@issuedAt,@expiresAt,@credentialCode)",{id:item.id,workerId:req.params.id,name,issuer,issuedAt:item.issuedAt,expiresAt:item.expiresAt,credentialCode:item.credentialCode});}await repo.audit(req.user.sub,"worker.certification","workers",req.params.id);res.status(201).json({certification:item});}
  catch(e){next(e);}
});
router.get("/activos/:id/incidencias",allowRoles(...all),async(req,res,next)=>{
  try{const asset=await repo.getById("assets",req.params.id);if(!asset||(req.user.role==="employee"&&asset.assignedWorkerId!==req.user.workerId))throw new HttpError(404,"No se encontró el activo.");const incidents=(await repo.list("incidents")).filter(x=>x.assetId===asset.id&&incidentVisibleTo(req.user,x));res.json(incidents);}
  catch(e){next(e);}
});router.get("/trabajadores",allowRoles(...manager),async(req,res,next)=>{
  try{
    let rows=await repo.list("workers");
    const rolesByWorker=new Map((await repo.list("users")).map(user=>[user.workerId,user.role]));
    const q=clean(req.query.q,100).toLowerCase(), department=req.query.departamento, role=req.query.rol;
    if(q)rows=rows.filter(x=>(x.fullName+" "+x.email+" "+x.jobTitle).toLowerCase().includes(q));
    if(department)rows=rows.filter(x=>x.departmentId===department);
    if(role)rows=rows.filter(x=>x.role===role||x.roleId===role||rolesByWorker.get(x.id)===role);
    if(role==="employee")rows=rows.filter(x=>x.status!=="inactive"&&x.active!==false&&rolesByWorker.get(x.id)==="employee");
    rows=rows.map(({passwordHash,...safe})=>safe);
    res.json(rows);
  }catch(error){next(error);}
});
router.post("/trabajadores",allowRoles(...admin),async(req,res,next)=>{
  try{
    const b=req.body||{},first=clean(b.givenName,80),last=clean(b.surname,80),email=clean(b.email,160).toLowerCase();
    const allowedRoles=["employee","technician","supportManager","administrator"];
    if(!first||!last||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof b.password!=="string"||b.password.length<12)throw new HttpError(400,"Completa nombre, apellidos, correo y una contraseña de al menos 12 caracteres.");
    const departments=await repo.list("departments"),specialties=repo.isDemo()?repo.current().specialties:await repo.list("specialties");
    if(!allowedRoles.includes(b.role)||!departments.some(x=>x.id===b.departmentId&&x.active!==false))throw new HttpError(400,"Rol o departamento no válido.");
    if(await repo.findUserByEmail(email))throw new HttpError(409,"Ya existe una cuenta con ese correo.");
    const worker={id:id("TRB"),userId:id("USR"),email,givenName:first,surname:last,fullName:first+" "+last,departmentId:b.departmentId,role:b.role,jobTitle:clean(b.jobTitle,120)||"Usuario",supportLevelId:b.role==="technician"?(b.supportLevelId||"L1"):null,specialtyIds:Array.isArray(b.specialtyIds)?b.specialtyIds.filter(x=>specialties.some(s=>s.id===x)):[],certifications:[],schedule:clean(b.schedule,80)||"Por definir",availability:"available",status:"active",active:true,maxConcurrentTickets:b.role==="technician"?(Number(b.maxConcurrentTickets)||8):0,passwordHash:await hashPassword(b.password)};
    await repo.createResource("workers",worker);await repo.audit(req.user.sub,"worker.create","workers",worker.id);
    const {passwordHash,...safe}=worker;res.status(201).json({worker:safe});
  }catch(error){next(error);}
});
router.patch("/trabajadores/:id",allowRoles(...admin),async(req,res,next)=>{
  try{
    const allowed=["departmentId","givenName","surname","jobTitle","supportLevelId","schedule","availability","status","maxConcurrentTickets"];
    const patch={};for(const key of allowed)if(req.body?.[key]!==undefined)patch[key]=typeof req.body[key]==="string"?clean(req.body[key],160):req.body[key];
    const result=await repo.updateResource("workers",req.params.id,patch);
    if(patch.status==="inactive"||req.body?.active===false){const user=repo.current().users.find(x=>x.workerId===req.params.id);if(user)user.active=false;}
    await repo.audit(req.user.sub,"worker.update","workers",req.params.id);res.json({worker:result});
  }catch(error){next(error);}
});
router.delete("/trabajadores/:id",allowRoles(...admin),async(req,res,next)=>{
  try{const item=await repo.updateResource("workers",req.params.id,{status:"inactive",active:false});const user=repo.current().users.find(x=>x.workerId===req.params.id);if(user)user.active=false;await repo.audit(req.user.sub,"worker.deactivate","workers",req.params.id);res.json({worker:item});}
  catch(error){next(error);}
});

router.get("/departamentos",allowRoles(...all),async(req,res,next)=>{try{res.json(await repo.list("departments"));}catch(e){next(e);}});
router.post("/departamentos",allowRoles(...admin),async(req,res,next)=>{
  try{const name=clean(req.body?.name,100);if(name.length<2)throw new HttpError(400,"Indica el nombre del departamento.");const item={id:id("DEP"),name,active:true};await repo.createResource("departments",item);await repo.audit(req.user.sub,"department.create","departments",item.id);res.status(201).json({department:item});}
  catch(e){next(e);}
});
router.patch("/departamentos/:id",allowRoles(...admin),async(req,res,next)=>{
  try{const patch={};if(req.body?.name!==undefined)patch.name=clean(req.body.name,100);if(req.body?.active!==undefined)patch.active=Boolean(req.body.active);const item=await repo.updateResource("departments",req.params.id,patch);await repo.audit(req.user.sub,"department.update","departments",item.id);res.json({department:item});}
  catch(e){next(e);}
});
router.delete("/departamentos/:id",allowRoles(...admin),async(req,res,next)=>{
  try{const item=await repo.updateResource("departments",req.params.id,{active:false});await repo.audit(req.user.sub,"department.deactivate","departments",req.params.id);res.json({department:item});}
  catch(e){next(e);}
});

router.get("/activos",allowRoles(...all),async(req,res,next)=>{
  try{let items=await repo.list("assets");if(req.query.departamento)items=items.filter(x=>x.departmentId===req.query.departamento);if(req.query.estado)items=items.filter(x=>x.status===req.query.estado);if(req.query.q){const q=clean(req.query.q,100).toLowerCase();items=items.filter(x=>(x.inventoryCode+" "+x.serialNumber+" "+x.model).toLowerCase().includes(q));}if(req.user.role==="employee")items=items.filter(x=>x.assignedWorkerId===req.user.workerId);res.json(items);}
  catch(e){next(e);}
});
router.post("/activos",allowRoles(...admin),async(req,res,next)=>{
  try{
    const b=req.body||{},inventoryCode=clean(b.inventoryCode,80),type=clean(b.type,80),model=clean(b.model,100),departmentId=clean(b.departmentId,80);
    if(!inventoryCode||!type||!model||!(await repo.list("departments")).some(x=>x.id===departmentId&&x.active!==false))throw new HttpError(400,"Código, tipo, modelo y departamento son obligatorios.");
    const item={id:id("ACT"),inventoryCode,type,brand:clean(b.brand,80),model,serialNumber:clean(b.serialNumber,100),processor:clean(b.processor,100),ramGb:Number(b.ramGb)||null,storageGb:Number(b.storageGb)||null,operatingSystem:clean(b.operatingSystem,100),installedSoftware:Array.isArray(b.installedSoftware)?b.installedSoftware.map(x=>clean(x,100)).slice(0,50):[],assignedWorkerId:b.assignedWorkerId||null,departmentId,ipAddress:clean(b.ipAddress,48)||null,status:clean(b.status,30)||"active",acquiredAt:b.acquiredAt||new Date().toISOString(),incidentIds:[]};
    await repo.createResource("assets",item);await repo.audit(req.user.sub,"asset.create","assets",item.id);res.status(201).json({asset:item});
  }catch(e){next(e);}
});
router.patch("/activos/:id",allowRoles(...admin),async(req,res,next)=>{
  try{const allowed=["inventoryCode","type","brand","model","serialNumber","processor","ramGb","storageGb","operatingSystem","assignedWorkerId","departmentId","ipAddress","status"];const patch={};for(const key of allowed)if(req.body?.[key]!==undefined)patch[key]=typeof req.body[key]==="string"?clean(req.body[key],160):req.body[key];const asset=await repo.updateResource("assets",req.params.id,patch);await repo.audit(req.user.sub,"asset.update","assets",asset.id);res.json({asset});}
  catch(e){next(e);}
});

router.get("/articulos",allowRoles(...all),async(req,res,next)=>{
  try{let items=await repo.list("articles");if(req.query.categoria)items=items.filter(x=>x.categoryId===req.query.categoria);if(req.query.q){const q=clean(req.query.q,120).toLowerCase();items=items.filter(x=>(x.title+" "+x.description+" "+x.solution).toLowerCase().includes(q));}if(req.user.role==="employee")items=items.filter(x=>x.published!==false);res.json(items);}
  catch(e){next(e);}
});
router.get("/articulos/:id",allowRoles(...all),async(req,res,next)=>{
  try{const item=await repo.getById("articles",req.params.id);if(!item||(!item.published&&req.user.role==="employee"))throw new HttpError(404,"No se encontró el artículo.");res.json(item);}
  catch(e){next(e);}
});
router.post("/articulos",allowRoles("technician","supportManager","administrator"),async(req,res,next)=>{
  try{const b=req.body||{},title=clean(b.title,160),description=clean(b.description,1000),categoryId=clean(b.categoryId,80),categories=repo.isDemo()?repo.current().catalogs.categories:await repo.list("categories");if(!title||!description||!categories.some(x=>x.id===categoryId))throw new HttpError(400,"Título, descripción y categoría válida son obligatorios.");const item={id:id("ART"),title,description,categoryId,causes:Array.isArray(b.causes)?b.causes.map(x=>clean(x,300)).slice(0,20):[],steps:Array.isArray(b.steps)?b.steps.map(x=>clean(x,500)).slice(0,30):[],commands:Array.isArray(b.commands)?b.commands.map(x=>clean(x,300)).slice(0,20):[],solution:clean(b.solution,2000),authorId:req.user.sub,authorWorkerId:req.user.workerId,updatedAt:new Date().toISOString(),published:b.published!==false};await repo.createResource("articles",item);await repo.audit(req.user.sub,"article.create","articles",item.id);res.status(201).json({article:item});}
  catch(e){next(e);}
});
router.post("/articulos/desde-incidencia/:incidentId",allowRoles("technician","supportManager","administrator"),async(req,res,next)=>{
  try{const incident=await repo.getById("incidents",req.params.incidentId);if(!incident||!["resolved","closed"].includes(incident.statusId))throw new HttpError(400,"La incidencia debe estar resuelta antes de crear un artículo.");const item={id:id("ART"),title:clean(req.body?.title||incident.subject||incident.description,160),description:clean(req.body?.description||incident.description,1000),categoryId:incident.categoryId,causes:Array.isArray(req.body?.causes)?req.body.causes.map(x=>clean(x,300)):[],steps:Array.isArray(req.body?.steps)?req.body.steps.map(x=>clean(x,500)):[],commands:[],solution:clean(req.body?.solution||incident.resolution?.text||"Solución derivada de una incidencia resuelta.",2000),authorId:req.user.sub,authorWorkerId:req.user.workerId,updatedAt:new Date().toISOString(),published:false};await repo.createResource("articles",item);await repo.audit(req.user.sub,"article.from-incident","articles",item.id);res.status(201).json({article:item});}
  catch(e){next(e);}
});
router.patch("/articulos/:id",allowRoles("technician","supportManager","administrator"),async(req,res,next)=>{
  try{const patch={};for(const key of ["title","description","solution"])if(req.body?.[key]!==undefined)patch[key]=clean(req.body[key],2000);if(req.body?.published!==undefined)patch.published=Boolean(req.body.published);const article=await repo.updateResource("articles",req.params.id,patch);await repo.audit(req.user.sub,"article.update","articles",article.id);res.json({article});}
  catch(e){next(e);}
});
module.exports=router;

