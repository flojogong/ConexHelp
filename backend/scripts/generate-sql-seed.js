const fs=require("node:fs");
const path=require("node:path");
const data=JSON.parse(fs.readFileSync(path.join(__dirname,"..","..","data","demo-data.json"),"utf8"));
const q=(v)=>v===null||v===undefined?"NULL":typeof v==="number"?String(v):typeof v==="boolean"?(v?"1":"0"):"N'"+String(v).replace(/'/g,"''")+"'";
const date=(v)=>v?q(v):"NULL";
const lines=[
  "USE ConexHelp;","GO",
  "-- Restablece los datos de demostración. Ejecutar solo en una base de pruebas.",
  "DELETE FROM dbo.Ratings; DELETE FROM dbo.Notifications; DELETE FROM dbo.Comments; DELETE FROM dbo.IncidentHistory;",
  "DELETE FROM dbo.Incidents; DELETE FROM dbo.Assets; DELETE FROM dbo.KnowledgeArticles; DELETE FROM dbo.Certifications;",
  "DELETE FROM dbo.WorkerSpecialties; DELETE FROM dbo.Workers; DELETE FROM dbo.Users; DELETE FROM dbo.Departments;",
  "DELETE FROM dbo.Roles; DELETE FROM dbo.Organizations; DELETE FROM dbo.Specialties; DELETE FROM dbo.Categories; DELETE FROM dbo.Channels;",
  "DELETE FROM dbo.Priorities; DELETE FROM dbo.IncidentStatuses; DELETE FROM dbo.SupportLevels; DELETE FROM dbo.SLAs;",
  "DELETE FROM dbo.AutomationRuns; DELETE FROM dbo.OperationLogs; DELETE FROM dbo.IdempotencyRequests;",
  "GO","BEGIN TRANSACTION;"
];
lines.push("INSERT dbo.Organizations(OrganizationId,Name,DemoOnly) VALUES("+[data.organization.id,data.organization.name,1].map(q).join(",")+");");
for(const x of data.roles)lines.push("INSERT dbo.Roles(RoleId,Name) VALUES("+q(x.id)+","+q(x.name)+");");
for(const x of data.departments)lines.push("INSERT dbo.Departments(DepartmentId,OrganizationId,Name,Active) VALUES("+[x.id,data.organization.id,x.name,1].map(q).join(",")+");");
for(const x of data.supportLevels)lines.push("INSERT dbo.SupportLevels(LevelId,Name,Description) VALUES("+q(x.id)+","+q(x.name)+","+q(x.role)+");");
for(const x of data.specialties)lines.push("INSERT dbo.Specialties(SpecialtyId,Name) VALUES("+q(x.id)+","+q(x.name)+");");
for(const x of data.catalogs.categories)lines.push("INSERT dbo.Categories(CategoryId,Name) VALUES("+q(x.id)+","+q(x.name)+");");
for(const x of data.catalogs.channels)lines.push("INSERT dbo.Channels(ChannelId,Name,DisplayName,Icon) VALUES("+[x.id,x.name,x.displayName,x.icon].map(q).join(",")+");");
for(const x of data.catalogs.priorities)lines.push("INSERT dbo.Priorities(PriorityId,Name,ResponseHours,ResolutionHours) VALUES("+[x.id,x.name,x.id==="critical"?1:x.id==="high"?4:x.id==="medium"?8:24,x.id==="critical"?4:x.id==="high"?8:x.id==="medium"?24:72].map(q).join(",")+");");
for(let i=0;i<data.catalogs.statuses.length;i++){const x=data.catalogs.statuses[i];lines.push("INSERT dbo.IncidentStatuses(StatusId,Name,SortOrder) VALUES("+[x.id,x.name,i+1].map(q).join(",")+");");}
for(const x of data.sla)lines.push("INSERT dbo.SLAs(SlaId,Priority,ResponseHours,ResolutionHours) VALUES("+[x.id,x.priorityId,x.responseHours,x.resolutionHours].map(q).join(",")+");");
for(const u of data.users)lines.push("INSERT dbo.Users(UserId,Email,PasswordHash,RoleId,Active) VALUES("+[u.id,u.email,u.passwordHash,u.role,1].map(q).join(",")+");");
for(const w of data.workers)lines.push("INSERT dbo.Workers(WorkerId,UserId,DepartmentId,FirstName,LastName,JobTitle,SupportLevel,Schedule,Availability,Status,MaxConcurrentTickets) VALUES("+[w.id,w.userId,w.departmentId,w.givenName,w.surname,w.jobTitle,w.supportLevelId,w.schedule,w.availability,w.status,w.maxConcurrentTickets].map(q).join(",")+");");
for(const w of data.workers)for(const sid of w.specialtyIds||[])lines.push("INSERT dbo.WorkerSpecialties(WorkerId,SpecialtyId) VALUES("+q(w.id)+","+q(sid)+");");
for(const w of data.workers)for(const c of w.certifications||[])lines.push("INSERT dbo.Certifications(CertificationId,WorkerId,Name,Issuer,CredentialCode) VALUES("+[c+"-"+w.id,w.id,c,"CONEX HELP Demo",c].map(q).join(",")+");");
for(const a of data.assets)lines.push("INSERT dbo.Assets(AssetId,InventoryCode,AssetType,Brand,Model,SerialNumber,Processor,RAMGB,StorageGB,OperatingSystem,InstalledSoftware,AssignedWorkerId,DepartmentId,IPAddress,Status,AcquiredAt) VALUES("+[a.id,a.inventoryCode,a.type,a.brand,a.model,a.serialNumber,a.processor,a.ramGb,a.storageGb,a.operatingSystem,JSON.stringify(a.installedSoftware),a.assignedWorkerId,a.departmentId,a.ipAddress,a.status,a.acquiredAt].map(q).join(",")+");");
for(const i of data.incidents){const requester=data.users.find(u=>u.id===i.requesterId),tech=data.technicians.find(t=>t.id===i.assignedTechnicianId),sla=data.sla.find(x=>x.priorityId===i.priorityId);lines.push("INSERT dbo.Incidents(IncidentId,RequesterWorkerId,DepartmentId,AssetId,CategoryId,Channel,Priority,Status,SupportLevel,AssignedWorkerId,SlaId,Subject,Description,CreatedAt,UpdatedAt,ClosedAt) VALUES("+[i.id,requester.workerId,i.departmentId,i.assetId,i.categoryId,i.channelId,i.priorityId,i.statusId,i.supportLevelId,tech?.workerId||null,sla?.id,i.subject,i.description,i.createdAt,i.updatedAt,i.closedAt].map(q).join(",")+");");
 for(const o of i.observations||[])lines.push("INSERT dbo.IncidentHistory(HistoryId,IncidentId,UserId,Action,NewValue,CreatedAt) VALUES(NEWID(),"+q(i.id)+","+q(o.authorId)+","+q(o.kind)+","+q(o.text)+","+q(o.createdAt)+");");
}
for(const a of data.articles)lines.push("INSERT dbo.KnowledgeArticles(ArticleId,Title,Description,CategoryId,CausesJson,StepsJson,CommandsJson,Solution,AuthorWorkerId,UpdatedAt,Published) VALUES("+[a.id,a.title,a.description,a.categoryId,JSON.stringify(a.causes),JSON.stringify(a.steps),JSON.stringify(a.commands),a.solution,data.users.find(u=>u.id===a.authorId)?.workerId,a.updatedAt,a.published].map(q).join(",")+");");
for(const n of data.notifications){const user=data.users.find(u=>u.id===n.recipientId);if(user)lines.push("INSERT dbo.Notifications(NotificationId,UserId,IncidentId,Type,Title,Message,CreatedAt,ReadAt) VALUES("+[n.id,user.id,n.incidentId,n.type,n.title,n.message,n.createdAt,n.readAt].map(q).join(",")+");");}
lines.push("COMMIT TRANSACTION;","GO","-- Cuentas ficticias: la contraseña de demostración se documenta en README; no reutilizar fuera de este entorno.");
fs.writeFileSync(path.join(__dirname,"..","..","database","scripts","004_demo_data.sql"),lines.join("\n")+"\n","utf8");
console.log("Demo SQL generated.");

