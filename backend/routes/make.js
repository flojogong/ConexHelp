const express=require("express");
const crypto=require("node:crypto");
const {rateLimit}=require("express-rate-limit");
const repo=require("../services/repository");
const config=require("../config");
const HttpError=require("../utils/HttpError");
const router=express.Router();
const limit=rateLimit({windowMs:60000,limit:30,standardHeaders:"draft-8",legacyHeaders:false});
function equalSafe(a,b){const x=Buffer.from(String(a||"")),y=Buffer.from(String(b||""));return x.length>0&&x.length===y.length&&crypto.timingSafeEqual(x,y);}

router.post("/resultados",limit,async(req,res,next)=>{
  try{
    if(!config.makeEnabled||!config.makeSecret)throw new HttpError(503,"La recepción de Make está desactivada. Configura MAKE_ENABLED y un secreto antes de habilitarla.");
    if(!equalSafe(req.get("x-make-secret"),config.makeSecret))throw new HttpError(401,"Integración no autorizada.","INTEGRATION_UNAUTHORIZED");
    const body=req.body||{},eventId=typeof body.eventId==="string"?body.eventId.trim().slice(0,120):"",eventType=typeof body.eventType==="string"?body.eventType.trim().slice(0,80):"";
    if(!eventId||!eventType)throw new HttpError(400,"eventId y eventType son obligatorios.");
    const existing=(await repo.list("automationRuns")).find(x=>x.externalEventId===eventId);
    if(existing)return res.status(200).json({duplicate:true,executionId:existing.id});
    const incidentId=typeof body.incidentId==="string"?body.incidentId.trim().slice(0,80):null;
    const run={id:"RUN-"+crypto.randomUUID(),provider:"Make",eventType,status:"received",incidentId,receivedAt:new Date().toISOString(),summary:"Resultado de integración registrado.",externalEventId:eventId};
    if(incidentId&&body.statusId){
      if(!repo.current().catalogs.statuses.some(x=>x.id===body.statusId))throw new HttpError(400,"statusId no pertenece al catálogo.");
      await repo.updateIncident(incidentId,{statusId:body.statusId,closedAt:body.statusId==="closed"?new Date().toISOString():null},null,"resultado-make");
      run.status="applied";
    }
    await repo.addAutomationRun(run);await repo.audit(null,"make.result","automationRuns",run.id);
    res.status(202).json({success:true,execution:run});
  }catch(error){next(error);}
});
module.exports=router;
