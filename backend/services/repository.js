const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const config = require("../config");
const HttpError = require("../utils/HttpError");
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "data", "demo-data.json"), "utf8"));
const demoStorePath = path.join(__dirname, "..", "..", "data", "demo-runtime.json");
function loadDemoStore() {
  try {
    const saved = JSON.parse(fs.readFileSync(demoStorePath, "utf8"));
    if (saved.schemaVersion !== seed.schemaVersion || !Array.isArray(saved.incidents) || !Array.isArray(saved.users) || !Array.isArray(saved.workers)) {
      throw new Error("El archivo de datos de demostración no tiene el formato esperado.");
    }
    return saved;
  } catch (error) {
    if (error.code === "ENOENT") return structuredClone(seed);
    throw error;
  }
}
let memory = config.dbMode === "demo" ? loadDemoStore() : structuredClone(seed);
function isDemo() { return config.dbMode === "demo"; }
function current() { return memory; }
function persistDemo() {
  if (!isDemo()) return;
  const temporaryPath = demoStorePath + "." + process.pid + ".tmp";
  fs.writeFileSync(temporaryPath, JSON.stringify(memory, null, 2) + "\n", "utf8");
  fs.renameSync(temporaryPath, demoStorePath);
}
function replaceDemo(next) { memory = structuredClone(next); persistDemo(); }
function resetDemo() { memory = structuredClone(seed); persistDemo(); return memory; }
function getSeed() { return structuredClone(seed); }
function randomId() { return crypto.randomUUID(); }

async function list(resource) {
  if (isDemo()) {
    if (!Array.isArray(memory[resource])) throw new HttpError(404, "Módulo desconocido.");
    return memory[resource];
  }
  const db = require("../db/sqlServer");
  const queries = {
    departments: "SELECT DepartmentId AS id, Name AS name, Active AS active FROM dbo.Departments ORDER BY Name",
    workers: "SELECT w.WorkerId AS id,w.UserId AS userId,w.FirstName AS givenName,w.LastName AS surname,CONCAT(w.FirstName,N' ',w.LastName) AS fullName,u.Email AS email,w.DepartmentId AS departmentId,u.RoleId AS role,r.Name AS roleName,w.JobTitle AS jobTitle,w.SupportLevel AS supportLevelId,w.Schedule AS schedule,w.Availability AS availability,w.Status AS status,w.MaxConcurrentTickets AS maxConcurrentTickets,(SELECT STRING_AGG(ws.SpecialtyId,N',') FROM dbo.WorkerSpecialties ws WHERE ws.WorkerId=w.WorkerId) AS specialtyCsv FROM dbo.Workers w JOIN dbo.Users u ON u.UserId=w.UserId JOIN dbo.Roles r ON r.RoleId=u.RoleId ORDER BY w.WorkerId",
    assets: "SELECT AssetId AS id,InventoryCode AS inventoryCode,AssetType AS type,Brand AS brand,Model AS model,SerialNumber AS serialNumber,Processor AS processor,RAMGB AS ramGb,StorageGB AS storageGb,OperatingSystem AS operatingSystem,InstalledSoftware AS installedSoftwareJson,AssignedWorkerId AS assignedWorkerId,DepartmentId AS departmentId,IPAddress AS ipAddress,Status AS status,AcquiredAt AS acquiredAt FROM dbo.Assets ORDER BY InventoryCode",
    articles: "SELECT ArticleId AS id,Title AS title,Description AS description,CategoryId AS categoryId,CausesJson AS causesJson,StepsJson AS stepsJson,CommandsJson AS commandsJson,Solution AS solution,AuthorWorkerId AS authorWorkerId,UpdatedAt AS updatedAt,Published AS published FROM dbo.KnowledgeArticles ORDER BY Title",
    incidents: "SELECT i.IncidentId AS id,i.RequesterWorkerId AS requesterWorkerId,i.DepartmentId AS departmentId,i.AssetId AS assetId,i.CategoryId AS categoryId,i.Channel AS channelId,i.Priority AS priorityId,i.Status AS statusId,i.SupportLevel AS supportLevelId,i.AssignedWorkerId AS assignedWorkerId,i.SlaId AS slaId,s.ResolutionHours AS slaTargetHours,i.Subject AS subject,i.Description AS description,i.CreatedAt AS createdAt,i.UpdatedAt AS updatedAt,i.ClosedAt AS closedAt,i.Resolution AS resolutionText,i.ResolutionAt AS resolutionAt,i.ResolvedByWorkerId AS resolvedByWorkerId FROM dbo.Incidents i LEFT JOIN dbo.SLAs s ON s.SlaId=i.SlaId ORDER BY i.CreatedAt DESC",
    notifications: "SELECT NotificationId AS id,UserId AS recipientId,IncidentId AS incidentId,Type AS type,Title AS title,Message AS message,CreatedAt AS createdAt,ReadAt AS readAt FROM dbo.Notifications ORDER BY CreatedAt DESC",
    automationRuns: "SELECT AutomationRunId AS id,Provider AS provider,EventType AS eventType,Status AS status,IncidentId AS incidentId,ReceivedAt AS receivedAt,Summary AS summary,ExternalEventId AS externalEventId FROM dbo.AutomationRuns ORDER BY ReceivedAt DESC",
    roles: "SELECT RoleId AS id,Name AS name FROM dbo.Roles",
    specialties: "SELECT SpecialtyId AS id,Name AS name FROM dbo.Specialties",
    supportLevels: "SELECT LevelId AS id,Name AS name,Description AS role FROM dbo.SupportLevels",
    users: "SELECT u.UserId AS id,u.Email AS email,u.PasswordHash AS passwordHash,u.RoleId AS role,w.WorkerId AS workerId,CONCAT(w.FirstName,N' ',w.LastName) AS fullName,w.DepartmentId AS departmentId,u.Active AS active FROM dbo.Users u LEFT JOIN dbo.Workers w ON w.UserId=u.UserId",
    sla: "SELECT SlaId AS id,Priority AS priorityId,ResponseHours AS responseHours,ResolutionHours AS resolutionHours FROM dbo.SLAs",
    ratings: "SELECT RatingId AS id,IncidentId AS incidentId,UserId AS userId,Score AS score,Comment AS comment,CreatedAt AS createdAt FROM dbo.Ratings",
    auditLog: "SELECT TOP 500 OperationId AS id,UserId AS userId,Action AS action,Resource AS resource,ResourceId AS resourceId,CreatedAt AS createdAt FROM dbo.OperationLogs ORDER BY CreatedAt DESC",
    incidentHistory: "SELECT HistoryId AS id,IncidentId AS incidentId,UserId AS userId,ActorRole AS authorRole,Action AS action,OldValue AS oldValue,NewValue AS newValue,CreatedAt AS createdAt FROM dbo.IncidentHistory ORDER BY CreatedAt",
    comments: "SELECT CommentId AS id,IncidentId AS incidentId,UserId AS userId,Body AS text,IsInternal AS isInternal,CreatedAt AS createdAt FROM dbo.Comments",
    certifications: "SELECT CertificationId AS id,WorkerId AS workerId,Name AS name,Issuer AS issuer,IssuedAt AS issuedAt,ExpiresAt AS expiresAt,CredentialCode AS credentialCode FROM dbo.Certifications",
    categories: "SELECT CategoryId AS id,Name AS name,Active AS active FROM dbo.Categories",
    channels: "SELECT ChannelId AS id,Name AS name,DisplayName AS displayName,Icon AS icon FROM dbo.Channels",
    priorities: "SELECT PriorityId AS id,Name AS name,ResponseHours AS responseHours,ResolutionHours AS resolutionHours FROM dbo.Priorities",
    incidentStatuses: "SELECT StatusId AS id,Name AS name,SortOrder AS sortOrder FROM dbo.IncidentStatuses"
  };
  if (!queries[resource]) throw new HttpError(400, "Consulta no disponible para este módulo.");
  const result = await db.run(queries[resource]);
  if(resource==="workers")return result.recordset.map(({specialtyCsv,...worker})=>({...worker,specialtyIds:specialtyCsv?specialtyCsv.split(","):[]}));
  return result.recordset;
}

async function findUserByEmail(email) {
  if (isDemo()) {
    const user=memory.users.find((item) => item.email.toLowerCase() === email.toLowerCase() && item.active);
    return user?{...user,supportLevelId:memory.workers.find(worker=>worker.id===user.workerId)?.supportLevelId||null,technicianId:memory.technicians.find(tech=>tech.workerId===user.workerId)?.id||null}:null;
  }
  const db = require("../db/sqlServer");
  const result = await db.run("SELECT TOP 1 u.UserId AS id,u.Email AS email,u.PasswordHash AS passwordHash,u.RoleId AS role,w.WorkerId AS workerId,CONCAT(w.FirstName,N' ',w.LastName) AS fullName,w.DepartmentId AS departmentId,w.SupportLevel AS supportLevelId,u.Active AS active FROM dbo.Users u LEFT JOIN dbo.Workers w ON w.UserId=u.UserId WHERE u.Email=@email AND u.Active=1", { email });
  return result.recordset[0] || null;
}

async function insertIncident(data) {
  if (isDemo()) {
    const incident = { ...data, id: "INC-" + String(1000 + memory.incidents.length + 1), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), observations: [], comments: [], closedAt: null, resolution: null, userConfirmation: null };
    memory.incidents.unshift(incident); persistDemo(); return incident;
  }
  const db = require("../db/sqlServer"), id = "INC-" + crypto.randomUUID();
  const params={id,requesterWorkerId:data.requesterWorkerId,departmentId:data.departmentId,assetId:data.assetId,categoryId:data.categoryId,channelId:data.channelId,priorityId:data.priorityId,statusId:data.statusId,supportLevelId:data.supportLevelId,assignedWorkerId:data.assignedWorkerId,slaId:data.slaId,subject:data.subject,description:data.description};
  await db.run("INSERT INTO dbo.Incidents(IncidentId,RequesterWorkerId,DepartmentId,AssetId,CategoryId,Channel,Priority,Status,SupportLevel,AssignedWorkerId,SlaId,Subject,Description,CreatedAt,UpdatedAt) VALUES(@id,@requesterWorkerId,@departmentId,@assetId,@categoryId,@channelId,@priorityId,@statusId,@supportLevelId,@assignedWorkerId,@slaId,@subject,@description,SYSUTCDATETIME(),SYSUTCDATETIME())", params);
  return { ...data, id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), observations: [], comments: [] };
}

async function updateIncident(id, fields, actorId, action, actorRole = "unknown") {
  if (isDemo()) {
    const incident = memory.incidents.find((item) => item.id === id);
    if (!incident) throw new HttpError(404, "No se encontró la incidencia.");
    const oldStatusId = incident.statusId;
    Object.assign(incident, fields, { updatedAt: new Date().toISOString() });
    if(fields.resolutionText)incident.resolution={text:fields.resolutionText,recordedAt:incident.updatedAt,recordedById:actorId};
    incident.observations = incident.observations || [];
    const statusChanged = fields.statusId && fields.statusId !== oldStatusId;
    incident.observations.push({ id: "OBS-" + randomId(), createdAt: incident.updatedAt, authorRole: actorRole, authorId: actorId, kind: action,
      ...(statusChanged ? { oldValue: oldStatusId, newValue: fields.statusId } : {}),
      text: statusChanged ? `Estado cambiado de ${oldStatusId} a ${fields.statusId}.` : action + " actualizado." });
    if (fields.statusId === "closed") incident.closedAt = incident.updatedAt;
    persistDemo();
    return incident;
  }
  const db = require("../db/sqlServer");
  const allowed = { statusId: "Status", priorityId: "Priority", categoryId: "CategoryId", supportLevelId: "SupportLevel", assignedWorkerId: "AssignedWorkerId", closedAt: "ClosedAt", resolutionText: "Resolution", resolutionAt:"ResolutionAt", resolvedByWorkerId:"ResolvedByWorkerId" };
  const sets = Object.keys(fields).filter((key) => allowed[key]);
  if (!sets.length) throw new HttpError(400, "No se recibieron campos válidos.");
  const params = { id, actorId, action, actorRole };
  const assignments = sets.map((key, index) => {
    params["v" + index] = fields[key];
    return allowed[key] + "=@v" + index;
  });
  const sqlText = (fields.statusId ? "DECLARE @previousStatus NVARCHAR(32); SELECT @previousStatus=Status FROM dbo.Incidents WHERE IncidentId=@id; " : "") +
    "UPDATE dbo.Incidents SET " + assignments.join(",") + ",UpdatedAt=SYSUTCDATETIME() WHERE IncidentId=@id; " +
    "IF @@ROWCOUNT=0 THROW 51000, 'INCIDENT_NOT_FOUND', 1; " +
    "INSERT INTO dbo.IncidentHistory(HistoryId,IncidentId,UserId,ActorRole,Action,OldValue,NewValue,CreatedAt) VALUES(NEWID(),@id,@actorId,@actorRole,@action," +
    (fields.statusId ? "@previousStatus,@newStatus" : "NULL,NULL") + ",SYSUTCDATETIME();";
  if(fields.statusId)params.newStatus=fields.statusId;
  await db.run(sqlText, params);
  const items = await list("incidents"), incident = items.find((item) => item.id === id);
  if (!incident) throw new HttpError(404, "No se encontró la incidencia.");
  return incident;
}

async function claimIncident(id, technician, actorId) {
  if (isDemo()) {
    const incident = memory.incidents.find((item) => item.id === id);
    if (!incident || !["new", "in-progress", "waiting-user"].includes(incident.statusId)) throw new HttpError(404, "No se encontró una incidencia abierta disponible.");
    if (incident.assignedTechnicianId || incident.assignedWorkerId) throw new HttpError(409, "Esta incidencia ya fue tomada o asignada a otro técnico.");
    const activeCount=memory.incidents.filter(item=>item.assignedWorkerId===technician.workerId&&!['closed','resolved'].includes(item.statusId)).length;
    if(technician.status!=="active"||technician.availability!=="available"||activeCount>=Number(technician.maxConcurrentTickets||0))throw new HttpError(409,"El técnico no está disponible o ya alcanzó su capacidad de incidencias.");
    Object.assign(incident, { assignedTechnicianId: technician.id, assignedWorkerId: technician.workerId, updatedAt: new Date().toISOString() });
    if (incident.statusId === "new") incident.statusId = "in-progress";
    incident.observations = incident.observations || [];
    incident.observations.push({ id: "OBS-" + randomId(), createdAt: incident.updatedAt, authorType: "technician", authorId: actorId, kind: "incidencia-tomada", text: "Incidencia asignada al técnico que la tomó." });
    persistDemo();
    return incident;
  }
  const db = require("../db/sqlServer");
  const result = await db.run(
    "UPDATE dbo.Incidents SET AssignedWorkerId=@workerId,Status=CASE WHEN Status=N'new' THEN N'in-progress' ELSE Status END,UpdatedAt=SYSUTCDATETIME() OUTPUT INSERTED.IncidentId AS id WHERE IncidentId=@id AND AssignedWorkerId IS NULL AND Status IN (N'new',N'in-progress',N'waiting-user');",
    { id, workerId: technician.workerId }
  );
  if (result.recordset?.length !== 1) throw new HttpError(409, "Esta incidencia ya fue tomada o dejó de estar disponible.");
  await db.run("INSERT dbo.IncidentHistory(HistoryId,IncidentId,UserId,ActorRole,Action,CreatedAt) VALUES(NEWID(),@id,@actorId,N'technician',N'incidencia-tomada',SYSUTCDATETIME())", { id, actorId });
  return getById("incidents", id);
}

async function addComment(incidentId, userId, text) {
  if (isDemo()) {
    const incident = memory.incidents.find((item) => item.id === incidentId);
    if (!incident) throw new HttpError(404, "No se encontró la incidencia.");
    const comment = { id: "COM-" + randomId(), incidentId, userId, text, createdAt: new Date().toISOString() };
    incident.comments = incident.comments || []; incident.comments.push(comment);
    incident.observations = incident.observations || [];
    incident.observations.push({ id: comment.id, createdAt: comment.createdAt, authorType: "technician", authorId: userId, kind: "comentario", text });
    persistDemo();
    return comment;
  }
  const db = require("../db/sqlServer"), id = "COM-" + randomId();
  await db.run("INSERT INTO dbo.Comments(CommentId,IncidentId,UserId,Body,CreatedAt) VALUES(@id,@incidentId,@userId,@text,SYSUTCDATETIME())", { id, incidentId, userId, text });
  await db.run("INSERT INTO dbo.IncidentHistory(HistoryId,IncidentId,UserId,Action,CreatedAt) VALUES(NEWID(),@incidentId,@userId,N'comentario',SYSUTCDATETIME())", { incidentId, userId });
  return { id, incidentId, userId, text, createdAt: new Date().toISOString() };
}

async function audit(userId, action, resource, resourceId) {
  if (isDemo()) {
    memory.auditLog.unshift({ id: randomId(), userId: userId || null, action, resource, resourceId: resourceId || null, createdAt: new Date().toISOString() });
    if (memory.auditLog.length > 500) memory.auditLog.length = 500;
    persistDemo();
    return;
  }
  const db = require("../db/sqlServer");
  await db.run("INSERT INTO dbo.OperationLogs(OperationId,UserId,Action,Resource,ResourceId,CreatedAt) VALUES(NEWID(),@userId,@action,@resource,@resourceId,SYSUTCDATETIME())", { userId: userId || null, action, resource, resourceId: resourceId || null });
}

async function getById(resource, id) {
  const values = await list(resource);
  return values.find((item) => item.id === id) || null;
}
async function createResource(resource, item) {
  if (isDemo()) {
    if (!Array.isArray(memory[resource])) throw new HttpError(400, "Módulo no disponible.");
    memory[resource].unshift(item);
    if(resource==="workers"){
      memory.users.unshift({id:item.userId,email:item.email,passwordHash:item.passwordHash,role:item.role,workerId:item.id,fullName:item.fullName,departmentId:item.departmentId,active:true});
      if(item.role==="technician"){
        const techId="TEC-"+crypto.randomUUID();
        memory.technicians.unshift({id:techId,workerId:item.id,userId:item.userId,fullName:item.fullName,name:item.fullName,team:(item.specialtyIds||[]).map(sid=>memory.specialties.find(s=>s.id===sid)?.name||sid).join(" · "),departmentId:item.departmentId,supportLevelId:item.supportLevelId,specialtyIds:item.specialtyIds||[],specialties:(item.specialtyIds||[]).map(sid=>memory.specialties.find(s=>s.id===sid)?.name||sid),certifications:item.certifications||[],schedule:item.schedule,availability:item.availability,status:item.status,maxConcurrentTickets:item.maxConcurrentTickets});
        item.technicianId=techId;
      }
    }
    persistDemo();
    return item;
  }
  const db = require("../db/sqlServer");
  if (resource === "departments") {
    await db.run("INSERT dbo.Departments(DepartmentId,OrganizationId,Name,Active) VALUES(@id,@organizationId,@name,1)", { id:item.id,organizationId:"ORG-DEMO",name:item.name });
  } else if (resource === "assets") {
    await db.run("INSERT dbo.Assets(AssetId,InventoryCode,AssetType,Brand,Model,SerialNumber,Processor,RAMGB,StorageGB,OperatingSystem,InstalledSoftware,AssignedWorkerId,DepartmentId,IPAddress,Status,AcquiredAt) VALUES(@id,@inventoryCode,@type,@brand,@model,@serialNumber,@processor,@ramGb,@storageGb,@operatingSystem,@software,@assignedWorkerId,@departmentId,@ipAddress,@status,@acquiredAt)", {
      id:item.id,inventoryCode:item.inventoryCode,type:item.type,brand:item.brand,model:item.model,serialNumber:item.serialNumber,
      processor:item.processor,ramGb:item.ramGb,storageGb:item.storageGb,operatingSystem:item.operatingSystem,
      software:JSON.stringify(item.installedSoftware||[]),assignedWorkerId:item.assignedWorkerId,departmentId:item.departmentId,
      ipAddress:item.ipAddress,status:item.status,acquiredAt:item.acquiredAt
    });
  } else if (resource === "articles") {
    await db.run("INSERT dbo.KnowledgeArticles(ArticleId,Title,Description,CategoryId,CausesJson,StepsJson,CommandsJson,Solution,AuthorWorkerId,UpdatedAt,Published) VALUES(@id,@title,@description,@categoryId,@causes,@steps,@commands,@solution,@authorWorkerId,SYSUTCDATETIME(),@published)", {
      id:item.id,title:item.title,description:item.description,categoryId:item.categoryId,causes:JSON.stringify(item.causes||[]),
      steps:JSON.stringify(item.steps||[]),commands:JSON.stringify(item.commands||[]),solution:item.solution,
      authorWorkerId:item.authorWorkerId,published:Boolean(item.published)
    });
  } else if (resource === "workers") {
    const transaction = new db.sql.Transaction(await db.connect());
    await transaction.begin();
    try {
      const request = new db.sql.Request(transaction);
      request.input("userId",item.userId).input("email",item.email).input("hash",item.passwordHash).input("role",item.role)
        .input("workerId",item.id).input("first",item.givenName).input("last",item.surname).input("departmentId",item.departmentId)
        .input("jobTitle",item.jobTitle).input("level",item.supportLevelId).input("schedule",item.schedule)
        .input("availability",item.availability).input("status",item.status).input("capacity",item.maxConcurrentTickets);
      await request.query("INSERT dbo.Users(UserId,Email,PasswordHash,RoleId,Active) VALUES(@userId,@email,@hash,@role,1); INSERT dbo.Workers(WorkerId,UserId,DepartmentId,FirstName,LastName,JobTitle,SupportLevel,Schedule,Availability,Status,MaxConcurrentTickets) VALUES(@workerId,@userId,@departmentId,@first,@last,@jobTitle,@level,@schedule,@availability,@status,@capacity)");
      for(const specialtyId of item.specialtyIds||[]){const itemRequest=new db.sql.Request(transaction);itemRequest.input("workerId",item.id).input("specialtyId",specialtyId);await itemRequest.query("INSERT dbo.WorkerSpecialties(WorkerId,SpecialtyId) VALUES(@workerId,@specialtyId)");}
      for(const certification of item.certifications||[]){const itemRequest=new db.sql.Request(transaction);itemRequest.input("certificationId",certification.id||("CERT-"+crypto.randomUUID())).input("workerId",item.id).input("name",certification.name||certification).input("issuer",certification.issuer||"Sin especificar");await itemRequest.query("INSERT dbo.Certifications(CertificationId,WorkerId,Name,Issuer) VALUES(@certificationId,@workerId,@name,@issuer)");}
      await transaction.commit();
    } catch (error) { await transaction.rollback(); throw error; }
  } else throw new HttpError(400, "Este módulo no admite altas.");
  return item;
}
async function updateResource(resource, id, patch) {
  if (isDemo()) {
    const item = await getById(resource,id);
    if (!item) throw new HttpError(404, "No se encontró el recurso.");
    Object.assign(item,patch);
    if(resource==="workers"){const user=memory.users.find((entry)=>entry.workerId===id);if(user){user.departmentId=item.departmentId;user.fullName=(item.givenName||"")+" "+(item.surname||"");if(item.active===false||item.status==="inactive")user.active=false;}}
    persistDemo();
    return item;
  }
  const db = require("../db/sqlServer");
  const specs = {
    departments:{table:"Departments",key:"DepartmentId",fields:{name:"Name",active:"Active"}},
    workers:{table:"Workers",key:"WorkerId",fields:{departmentId:"DepartmentId",givenName:"FirstName",surname:"LastName",jobTitle:"JobTitle",supportLevelId:"SupportLevel",schedule:"Schedule",availability:"Availability",status:"Status",maxConcurrentTickets:"MaxConcurrentTickets"}},
    assets:{table:"Assets",key:"AssetId",fields:{inventoryCode:"InventoryCode",type:"AssetType",brand:"Brand",model:"Model",serialNumber:"SerialNumber",processor:"Processor",ramGb:"RAMGB",storageGb:"StorageGB",operatingSystem:"OperatingSystem",assignedWorkerId:"AssignedWorkerId",departmentId:"DepartmentId",ipAddress:"IPAddress",status:"Status"}},
    articles:{table:"KnowledgeArticles",key:"ArticleId",fields:{title:"Title",description:"Description",categoryId:"CategoryId",solution:"Solution",published:"Published"}}
  };
  const spec = specs[resource];
  if (!spec) throw new HttpError(400,"Este módulo no admite modificaciones.");
  const pairs = Object.entries(patch).filter(([key])=>spec.fields[key]);
  if (!pairs.length) throw new HttpError(400,"No se recibieron campos editables.");
  const params={id};
  const sets=pairs.map(([key,value],index)=>{params["v"+index]=value;return spec.fields[key]+"=@v"+index;});
  await db.run("UPDATE dbo."+spec.table+" SET "+sets.join(",")+" WHERE "+spec.key+"=@id; IF @@ROWCOUNT=0 THROW 51000, 'RESOURCE_NOT_FOUND', 1;",params);
  if(resource==="workers"&&(patch.status==="inactive"||patch.active===false))await db.run("UPDATE dbo.Users SET Active=0 WHERE UserId=(SELECT UserId FROM dbo.Workers WHERE WorkerId=@id)",{id});
  return (await getById(resource,id)) || {id,...patch};
}
async function addNotification(item) {
  if (isDemo()) { memory.notifications.unshift(item); persistDemo(); return item; }
  const db=require("../db/sqlServer");
  await db.run("INSERT dbo.Notifications(NotificationId,UserId,IncidentId,Type,Title,Message,CreatedAt) VALUES(@id,@recipientId,@incidentId,@type,@title,@message,SYSUTCDATETIME())",item);
  return item;
}
async function addAutomationRun(item) {
  if (isDemo()) { memory.automationRuns.unshift(item); persistDemo(); return item; }
  const db=require("../db/sqlServer");
  await db.run("INSERT dbo.AutomationRuns(AutomationRunId,Provider,EventType,Status,IncidentId,ReceivedAt,Summary,ExternalEventId) VALUES(@id,@provider,@eventType,@status,@incidentId,SYSUTCDATETIME(),@summary,@externalEventId)",item);
  return item;
}
async function addRating(item) {
  if (isDemo()) { memory.ratings.unshift(item); persistDemo(); return item; }
  const db=require("../db/sqlServer");
  await db.run("INSERT dbo.Ratings(RatingId,IncidentId,UserId,Score,Comment,CreatedAt) VALUES(@id,@incidentId,@userId,@score,@comment,SYSUTCDATETIME())",item);
  return item;
}
async function reserveIdempotency(key,userId,method,route) {
  const db=require("../db/sqlServer");
  try{
    await db.run("INSERT dbo.IdempotencyRequests(IdempotencyKey,UserId,Method,Route,ResponseStatus,ResponseJson,ExpiresAt) VALUES(@key,@userId,@method,@route,102,N'{}',DATEADD(hour,24,SYSUTCDATETIME()))",{key,userId,method,route});
    return null;
  }catch(error){
    if(error.number!==2627&&error.number!==2601)throw error;
    const result=await db.run("SELECT ResponseStatus AS status,ResponseJson AS body,ExpiresAt AS expiresAt FROM dbo.IdempotencyRequests WHERE IdempotencyKey=@key AND UserId=@userId AND Method=@method AND Route=@route",{key,userId,method,route});
    return result.recordset[0]||null;
  }
}
async function finishIdempotency(key,userId,method,route,status,body) {
  const db=require("../db/sqlServer");
  await db.run("UPDATE dbo.IdempotencyRequests SET ResponseStatus=@status,ResponseJson=@body WHERE IdempotencyKey=@key AND UserId=@userId AND Method=@method AND Route=@route",{key,userId,method,route,status,body:JSON.stringify(body)});
}

async function userIdForWorker(workerId) {
  if(isDemo()) return memory.workers.find((item)=>item.id===workerId)?.userId||null;
  const db=require("../db/sqlServer");
  const result=await db.run("SELECT UserId AS id FROM dbo.Workers WHERE WorkerId=@workerId",{workerId});
  return result.recordset[0]?.id||null;
}

async function markNotificationRead(id,userId) {
  if(isDemo()){
    const item=memory.notifications.find((row)=>row.id===id&&row.recipientId===userId);
    if(!item)throw new HttpError(404,"No se encontró la notificación.");
    item.readAt=new Date().toISOString();persistDemo();return item;
  }
  const db=require("../db/sqlServer");
  await db.run("UPDATE dbo.Notifications SET ReadAt=SYSUTCDATETIME() WHERE NotificationId=@id AND UserId=@userId; IF @@ROWCOUNT=0 THROW 51000, 'NOTIFICATION_NOT_FOUND', 1;",{id,userId});
  return {id,recipientId:userId,readAt:new Date().toISOString()};
}
module.exports = { isDemo, current, replaceDemo, resetDemo, getSeed, list, findUserByEmail, insertIncident, updateIncident, claimIncident, addComment, audit, getById, createResource, updateResource, addNotification, addAutomationRun, addRating, markNotificationRead, userIdForWorker, reserveIdempotency, finishIdempotency };











