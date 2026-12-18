const express=require("express");
const crypto=require("node:crypto");
const {rateLimit}=require("express-rate-limit");
const repo=require("../services/repository");
const config=require("../config");
const HttpError=require("../utils/HttpError");
const {allowRoles}=require("../middleware/auth");
const router=express.Router();
const manager=["supportManager","administrator"];
const all=["employee","technician","supportManager","administrator"];
const makeLimit=rateLimit({windowMs:60*1000,limit:30,standardHeaders:"draft-8",legacyHeaders:false});

router.get("/notificaciones",allowRoles(...all),async(req,res,next)=>{
  try{const items=await repo.list("notifications");res.json(req.user.role==="administrator"||req.user.role==="supportManager"?items:items.filter(x=>x.recipientId===req.user.sub));}
  catch(e){next(e);}
});
router.patch("/notificaciones/:id/leida",allowRoles(...all),async(req,res,next)=>{
  try{const item=await repo.markNotificationRead(req.params.id,req.user.sub);await repo.audit(req.user.sub,"notification.read","notifications",item.id);res.json({notification:item});}
  catch(e){next(e);}
});

router.get("/auditoria",allowRoles("administrator"),async(req,res,next)=>{try{res.json(await repo.list("auditLog"));}catch(e){next(e);}});
router.get("/sla",allowRoles(...all),async(req,res,next)=>{try{res.json(await repo.list("sla"));}catch(e){next(e);}});
router.get("/estadisticas",allowRoles(...all),async(req,res,next)=>{
  try{
    let incidents=await repo.list("incidents");
    if(req.user.role==="employee")incidents=incidents.filter(x=>x.requesterId===req.user.sub||x.requesterWorkerId===req.user.workerId);
    if(req.user.role==="technician")incidents=incidents.filter(x=>x.assignedTechnicianId===req.user.technicianId||x.assignedWorkerId===req.user.workerId);
    const catalogs=repo.isDemo()?repo.current():null;
    const [statuses,priorities,departments,categories]=repo.isDemo()
      ?[catalogs.catalogs.statuses,catalogs.catalogs.priorities,catalogs.departments,catalogs.catalogs.categories]
      :await Promise.all(["incidentStatuses","priorities","departments","categories"].map(name=>repo.list(name)));
    const countBy=(key,values)=>values.map((entry)=>({id:entry.id,name:entry.name,count:incidents.filter(x=>x[key]===entry.id).length}));
    const active=incidents.filter(x=>!["closed","resolved"].includes(x.statusId));
    const breached=active.filter(x=>x.createdAt&&x.slaTargetHours&&Date.now()-new Date(x.createdAt).getTime()>x.slaTargetHours*3600000);
    const notifications=await repo.list("notifications");
    const supportLeads=(await repo.list("users")).filter(user=>["supportManager","administrator"].includes(user.role)&&user.active!==false);
    for(const ticket of breached){if(!notifications.some(n=>n.type==="sla-warning"&&n.incidentId===ticket.id)){for(const lead of supportLeads)await repo.addNotification({id:"NOT-"+crypto.randomUUID(),type:"sla-warning",incidentId:ticket.id,recipientId:lead.id,title:"SLA próximo o incumplido "+ticket.id,message:"Revisa los tiempos de atención de esta incidencia.",createdAt:new Date().toISOString(),readAt:null});}}
    const durations=incidents.filter(x=>x.closedAt).map(x=>new Date(x.closedAt)-new Date(x.createdAt)).filter(Number.isFinite);
    res.json({
      total:incidents.length,open:active.length,byStatus:countBy("statusId",statuses),
      byPriority:countBy("priorityId",priorities),
      byDepartment:countBy("departmentId",departments),
      byCategory:countBy("categoryId",categories),
      slaBreaches:breached.length,
      averageResolutionHours:durations.length?Math.round(durations.reduce((a,b)=>a+b,0)/durations.length/3600000*10)/10:0
    });
  }catch(e){next(e);}
});

router.get("/automatizaciones/ejecuciones",allowRoles(...manager),async(req,res,next)=>{
  try{res.json(await repo.list("automationRuns"));}
  catch(e){next(e);}
});

router.post("/demo/restaurar",allowRoles("administrator"),async(req,res,next)=>{
  try{
    if(!config.demoResetEnabled)throw new HttpError(503,"La restauración está desactivada por configuración.");
    if(req.body?.confirmacion!=="RESTAURAR DEMO")throw new HttpError(400,"Para confirmar, envía confirmacion: RESTAURAR DEMO.");
    if(!repo.isDemo())throw new HttpError(409,"Para SQL Server, restaura el entorno siguiendo el script SQL documentado.");
    repo.resetDemo();await repo.audit(req.user.sub,"demo.reset","demo","ORG-DEMO");
    res.json({success:true,message:"Entorno de demostración restaurado a sus datos ficticios iniciales."});
  }catch(e){next(e);}
});

module.exports=router;


