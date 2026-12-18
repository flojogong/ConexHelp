const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const departments = [
  ["DEP-ADM","Administración"],["DEP-FIN","Finanzas"],["DEP-DIR","Dirección"],
  ["DEP-RH","Recursos Humanos"],["DEP-COM","Comercial"],["DEP-MKT","Marketing"],["DEP-IT","Informática"]
].map(([id,name]) => ({id,name,active:true}));
const roles = [
  {id:"employee",name:"Empleado"},{id:"technician",name:"Técnico"},
  {id:"supportManager",name:"Responsable de soporte"},{id:"administrator",name:"Administrador"}
];
const specialties = [
  ["hardware","Hardware"],["windows","Windows"],["software","Software"],["networks","Redes"],
  ["cmd","CMD"],["powershell","PowerShell"],["active-directory","Active Directory"],
  ["m365","Microsoft 365"],["cybersecurity","Ciberseguridad"]
].map(([id,name])=>({id,name}));
const supportLevels = [{id:"L1",name:"Nivel 1",role:"Atención inicial"},{id:"L2",name:"Nivel 2",role:"Especialista"},{id:"L3",name:"Nivel 3",role:"Especialista avanzado"}];
const catalogs = {
  channels:[["email","Correo","Correo electrónico","mail"],["whatsapp","WhatsApp","WhatsApp","whatsapp"],["web","Formulario","Formulario web","web"],["phone","Teléfono","Teléfono","phone"]].map(([id,name,displayName,icon])=>({id,name,displayName,icon})),
  categories:specialties.map(({id,name})=>({id,name})),
  priorities:[["critical","Crítica"],["high","Alta"],["medium","Media"],["low","Baja"]].map(([id,name])=>({id,name})),
  statuses:[["new","Nueva","new"],["in-progress","En atención","progress"],["waiting-user","Pendiente de usuario","waiting"],["resolved","Resuelta","resolved"],["closed","Cerrada","closed"]].map(([id,name,style])=>({id,name,shortName:name,style}))
};
const users=[], workers=[], technicians=[];
const password="ConexDemo2026!";
function addUser(id,email,role,workerId,fullName,departmentId) {
  const salt="conex-demo-"+id.toLowerCase();
  users.push({id,email,passwordHash:"scrypt$"+salt+"$"+crypto.scryptSync(password,salt,64).toString("hex"),role,workerId,fullName,departmentId,active:true});
}
for(let i=1;i<=30;i++){
  const id="TRB-"+String(i).padStart(3,"0"), d=departments[(i-1)%7], n="Empleado Demostración "+String(i).padStart(2,"0"), email="empleado"+String(i).padStart(2,"0")+"@conexhelp.test";
  addUser("USR-"+String(i).padStart(3,"0"),email,"employee",id,n,d.id);
  workers.push({id,userId:"USR-"+String(i).padStart(3,"0"),givenName:"Empleado",surname:"Demostración "+String(i).padStart(2,"0"),fullName:n,email,departmentId:d.id,role:"Empleado",jobTitle:"Usuario interno",supportLevelId:null,specialtyIds:[],certifications:[],schedule:"L-V 09:00-17:00",availability:"available",status:"active",maxConcurrentTickets:0});
}
const techSpecialties=[["hardware","windows"],["networks","hardware"],["m365","active-directory"],["software","windows"],["cybersecurity","networks"],["active-directory","m365"]];
for(let i=1;i<=6;i++){
  const id="TRB-TECH-"+String(i).padStart(2,"0"), userId="USR-TECH-"+String(i).padStart(2,"0"), email="tecnico"+String(i).padStart(2,"0")+"@conexhelp.test", name="Técnico Demo "+String(i).padStart(2,"0"), level=["L1","L1","L2","L2","L3","L3"][i-1], specs=techSpecialties[i-1];
  addUser(userId,email,"technician",id,name,"DEP-IT");
  const t={id:"TEC-"+String(i).padStart(3,"0"),workerId:id,userId,fullName:name,name,email,team:specs.map(s=>specialties.find(x=>x.id===s).name).join(" · "),departmentId:"DEP-IT",supportLevelId:level,specialtyIds:specs,specialties:specs.map(s=>specialties.find(x=>x.id===s).name),certifications:["CERT-DEMO-"+String(i).padStart(2,"0")],schedule:"L-V 08:00-16:00",availability:i===6?"busy":"available",status:"active",maxConcurrentTickets:8};
  technicians.push(t); workers.push({id,userId,givenName:"Técnico",surname:"Demo "+String(i).padStart(2,"0"),fullName:name,email,departmentId:"DEP-IT",role:"Técnico",jobTitle:"Técnico de soporte",supportLevelId:level,specialtyIds:specs,certifications:t.certifications,schedule:t.schedule,availability:t.availability,status:"active",maxConcurrentTickets:8});
}
addUser("USR-MGR-01","responsable@conexhelp.test","supportManager","TRB-MGR-01","Responsable Demo","DEP-IT");
workers.push({id:"TRB-MGR-01",userId:"USR-MGR-01",givenName:"Responsable",surname:"Demo",fullName:"Responsable Demo",email:"responsable@conexhelp.test",departmentId:"DEP-IT",role:"Responsable de soporte",jobTitle:"Responsable de soporte",supportLevelId:"L3",specialtyIds:["hardware","networks","cybersecurity"],certifications:[],schedule:"L-V 09:00-17:00",availability:"available",status:"active",maxConcurrentTickets:20});
addUser("USR-ADM-01","admin@conexhelp.test","administrator","TRB-ADM-01","Administrador Demo","DEP-IT");
workers.push({id:"TRB-ADM-01",userId:"USR-ADM-01",givenName:"Administrador",surname:"Demo",fullName:"Administrador Demo",email:"admin@conexhelp.test",departmentId:"DEP-IT",role:"Administrador",jobTitle:"Administrador",supportLevelId:null,specialtyIds:[],certifications:[],schedule:"L-V 09:00-17:00",availability:"available",status:"active",maxConcurrentTickets:0});

const issues=["El equipo no inicia","No hay conexión a la red","Problema de acceso a Microsoft 365","Aplicación se cierra al iniciar","Solicitud de restablecimiento de contraseña","Impresora sin conexión","Actualización pendiente de Windows","Sospecha de correo malicioso","Permisos de carpeta compartida","VPN no conecta"];
const statuses=catalogs.statuses.map(x=>x.id), priorities=catalogs.priorities.map(x=>x.id), now=Date.now();
const incidents=Array.from({length:50},(_,k)=>{
  const i=k+1, requester=users[(i-1)%30], worker=workers.find(x=>x.id===requester.workerId), tech=technicians[(i-1)%6], statusId=statuses[k%5], priorityId=i%12===0?"critical":priorities[i%4], category=catalogs.categories[k%9], createdAt=new Date(now-((i%27)+1)*86400000).toISOString(), closed=statusId==="closed", issue=issues[k%10];
  return {id:"INC-"+String(1000+i),requesterId:requester.id,requesterName:requester.fullName,requesterDepartmentId:worker.departmentId,departmentId:worker.departmentId,createdAt,updatedAt:createdAt,channelId:catalogs.channels[k%4].id,categoryId:category.id,category:category.name,description:issue,subject:issue,priorityId,supportLevelId:tech.supportLevelId,assignedTechnicianId:i%9===0?null:tech.id,statusId,assetId:"ACT-"+String(((i-1)%40)+1).padStart(3,"0"),escalationLevel:tech.supportLevelId,observations:[{id:"OBS-"+(1000+i)+"-01",createdAt,authorType:"user",authorId:requester.id,kind:"registro",text:"Incidencia ficticia de demostración recibida por "+catalogs.channels[k%4].name+"."}],comments:[],resolution:["closed","resolved"].includes(statusId)?{text:"Solución de demostración documentada.",recordedAt:createdAt,recordedById:tech.userId}:null,userConfirmation:closed?{confirmed:true,text:"Confirmación ficticia.",confirmedAt:createdAt,confirmedById:requester.id}:null,closedAt:closed?createdAt:null,slaTargetHours:priorityId==="critical"?4:priorityId==="high"?8:priorityId==="medium"?24:72};
});
const assetTypes=["Ordenador","Portátil","Monitor","Impresora","Servidor","Dispositivo de red","Periférico"];
const assets=Array.from({length:40},(_,k)=>{
 const i=k+1, employee=workers[k%30];
 return {id:"ACT-"+String(i).padStart(3,"0"),inventoryCode:"CH-2026-"+String(i).padStart(4,"0"),type:assetTypes[k%7],brand:["Lenovo","Dell","HP","Acer","Microsoft"][k%5],model:"Modelo Demo "+String(i).padStart(2,"0"),serialNumber:"DEMO-SN-"+String(i).padStart(5,"0"),processor:k%3===0?"Procesador Demo i7":"Procesador Demo i5",ramGb:[8,16,32][k%3],storageGb:[256,512,1024][k%3],operatingSystem:k%4===0?"Windows 11 Pro":"Windows 10 Pro",installedSoftware:["Microsoft 365","Defender","Navegador corporativo"],assignedWorkerId:employee.id,employeeId:employee.id,departmentId:employee.departmentId,ipAddress:k%2===0?"192.0.2."+String(i+10):null,status:k%15===0?"maintenance":"active",acquiredAt:new Date(Date.UTC(2023+k%4,k%12,1)).toISOString(),incidentIds:incidents.filter(x=>x.assetId==="ACT-"+String(i).padStart(3,"0")).map(x=>x.id)};
});
const topics=[["hardware","Revisar el encendido de un ordenador"],["hardware","Conectar y calibrar un monitor"],["hardware","Diagnóstico inicial de impresoras"],["windows","Reparar Windows Update"],["windows","Iniciar Windows en modo seguro"],["software","Resolver errores de inicio de aplicaciones"],["software","Instalar software autorizado"],["networks","Diagnóstico de conectividad de red"],["networks","Solucionar una conexión VPN"],["cmd","Comandos básicos de diagnóstico CMD"],["powershell","Consultar servicios con PowerShell"],["active-directory","Restablecer contraseña de dominio"],["active-directory","Revisar pertenencia a grupos"],["m365","Resolver problemas de inicio en Microsoft 365"],["cybersecurity","Identificar un correo sospechoso"]];
const articles=topics.map(([categoryId,title],k)=>({id:"ART-"+String(k+1).padStart(3,"0"),title,description:"Guía ficticia de demostración: "+title+".",categoryId,category:specialties.find(x=>x.id===categoryId)?.name||categoryId,causes:["Configuración incorrecta","Interrupción temporal","Permisos pendientes"],steps:["Confirma el síntoma y a quién afecta.","Revisa conexiones y estado del servicio.","Aplica el diagnóstico indicado.","Documenta el resultado o escala el caso."],commands:categoryId==="cmd"?["ipconfig /all","ping 127.0.0.1"]:categoryId==="powershell"?["Get-Service","Get-ComputerInfo"]:[],solution:"Si persiste, registra una incidencia e incluye los pasos realizados.",authorId:technicians[k%6].userId,updatedAt:new Date(now-k*86400000).toISOString(),published:true}));
const notifications=incidents.slice(0,20).map((t,k)=>({id:"NOT-"+String(k+1).padStart(3,"0"),type:["new-incident","assignment","status-change","sla-warning","resolution"][k%5],incidentId:t.id,recipientId:technicians[k%6].userId,title:"Actualización de incidencia "+t.id,message:"Aviso ficticio del entorno de demostración.",createdAt:t.updatedAt,readAt:null}));
const store={schemaVersion:2,generatedAt:new Date().toISOString(),currentTechnicianId:"TEC-001",organization:{id:"ORG-DEMO",name:"Organización Demo CONEX HELP"},roles,departments,specialties,supportLevels,catalogs,users,workers,technicians,incidents,assets,articles,notifications,sla:[["critical",1,4],["high",4,8],["medium",8,24],["low",24,72]].map(([priorityId,responseHours,resolutionHours])=>({id:"SLA-"+priorityId.toUpperCase(),priorityId,responseHours,resolutionHours})),automationRuns:[],ratings:[],auditLog:[]};
fs.writeFileSync(path.join(__dirname,"..","..","data","demo-data.json"),JSON.stringify(store,null,2)+"\n","utf8");
console.log("Demo data generated.");
