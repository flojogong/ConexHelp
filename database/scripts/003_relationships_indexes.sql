USE ConexHelp;
GO
IF COL_LENGTH(N'dbo.IncidentHistory',N'ActorRole') IS NULL ALTER TABLE dbo.IncidentHistory ADD ActorRole NVARCHAR(32) NULL;
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Departments_Organizations') ALTER TABLE dbo.Departments ADD CONSTRAINT FK_Departments_Organizations FOREIGN KEY(OrganizationId) REFERENCES dbo.Organizations(OrganizationId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Users_Roles') ALTER TABLE dbo.Users ADD CONSTRAINT FK_Users_Roles FOREIGN KEY(RoleId) REFERENCES dbo.Roles(RoleId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Workers_Users') ALTER TABLE dbo.Workers ADD CONSTRAINT FK_Workers_Users FOREIGN KEY(UserId) REFERENCES dbo.Users(UserId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Workers_Departments') ALTER TABLE dbo.Workers ADD CONSTRAINT FK_Workers_Departments FOREIGN KEY(DepartmentId) REFERENCES dbo.Departments(DepartmentId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Workers_SupportLevels') ALTER TABLE dbo.Workers ADD CONSTRAINT FK_Workers_SupportLevels FOREIGN KEY(SupportLevel) REFERENCES dbo.SupportLevels(LevelId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_WorkerSpecialties_Workers') ALTER TABLE dbo.WorkerSpecialties ADD CONSTRAINT FK_WorkerSpecialties_Workers FOREIGN KEY(WorkerId) REFERENCES dbo.Workers(WorkerId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_WorkerSpecialties_Specialties') ALTER TABLE dbo.WorkerSpecialties ADD CONSTRAINT FK_WorkerSpecialties_Specialties FOREIGN KEY(SpecialtyId) REFERENCES dbo.Specialties(SpecialtyId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Certifications_Workers') ALTER TABLE dbo.Certifications ADD CONSTRAINT FK_Certifications_Workers FOREIGN KEY(WorkerId) REFERENCES dbo.Workers(WorkerId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Assets_Workers') ALTER TABLE dbo.Assets ADD CONSTRAINT FK_Assets_Workers FOREIGN KEY(AssignedWorkerId) REFERENCES dbo.Workers(WorkerId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Assets_Departments') ALTER TABLE dbo.Assets ADD CONSTRAINT FK_Assets_Departments FOREIGN KEY(DepartmentId) REFERENCES dbo.Departments(DepartmentId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Requesters') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Requesters FOREIGN KEY(RequesterWorkerId) REFERENCES dbo.Workers(WorkerId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Departments') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Departments FOREIGN KEY(DepartmentId) REFERENCES dbo.Departments(DepartmentId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Assets') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Assets FOREIGN KEY(AssetId) REFERENCES dbo.Assets(AssetId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Categories') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Categories FOREIGN KEY(CategoryId) REFERENCES dbo.Categories(CategoryId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Channels') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Channels FOREIGN KEY(Channel) REFERENCES dbo.Channels(ChannelId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Priorities') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Priorities FOREIGN KEY(Priority) REFERENCES dbo.Priorities(PriorityId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Statuses') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Statuses FOREIGN KEY(Status) REFERENCES dbo.IncidentStatuses(StatusId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Levels') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Levels FOREIGN KEY(SupportLevel) REFERENCES dbo.SupportLevels(LevelId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Resolver') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Resolver FOREIGN KEY(ResolvedByWorkerId) REFERENCES dbo.Workers(WorkerId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_Assignee') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_Assignee FOREIGN KEY(AssignedWorkerId) REFERENCES dbo.Workers(WorkerId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Incidents_SLA') ALTER TABLE dbo.Incidents ADD CONSTRAINT FK_Incidents_SLA FOREIGN KEY(SlaId) REFERENCES dbo.SLAs(SlaId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Comments_Incidents') ALTER TABLE dbo.Comments ADD CONSTRAINT FK_Comments_Incidents FOREIGN KEY(IncidentId) REFERENCES dbo.Incidents(IncidentId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Comments_Users') ALTER TABLE dbo.Comments ADD CONSTRAINT FK_Comments_Users FOREIGN KEY(UserId) REFERENCES dbo.Users(UserId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_History_Incidents') ALTER TABLE dbo.IncidentHistory ADD CONSTRAINT FK_History_Incidents FOREIGN KEY(IncidentId) REFERENCES dbo.Incidents(IncidentId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Knowledge_Categories') ALTER TABLE dbo.KnowledgeArticles ADD CONSTRAINT FK_Knowledge_Categories FOREIGN KEY(CategoryId) REFERENCES dbo.Categories(CategoryId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Knowledge_Authors') ALTER TABLE dbo.KnowledgeArticles ADD CONSTRAINT FK_Knowledge_Authors FOREIGN KEY(AuthorWorkerId) REFERENCES dbo.Workers(WorkerId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Notifications_Users') ALTER TABLE dbo.Notifications ADD CONSTRAINT FK_Notifications_Users FOREIGN KEY(UserId) REFERENCES dbo.Users(UserId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Notifications_Incidents') ALTER TABLE dbo.Notifications ADD CONSTRAINT FK_Notifications_Incidents FOREIGN KEY(IncidentId) REFERENCES dbo.Incidents(IncidentId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Ratings_Incidents') ALTER TABLE dbo.Ratings ADD CONSTRAINT FK_Ratings_Incidents FOREIGN KEY(IncidentId) REFERENCES dbo.Incidents(IncidentId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Ratings_Users') ALTER TABLE dbo.Ratings ADD CONSTRAINT FK_Ratings_Users FOREIGN KEY(UserId) REFERENCES dbo.Users(UserId);
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Idempotency_Users') ALTER TABLE dbo.IdempotencyRequests ADD CONSTRAINT FK_Idempotency_Users FOREIGN KEY(UserId) REFERENCES dbo.Users(UserId);
CREATE INDEX IX_Incidents_StatusPriorityCreated ON dbo.Incidents(Status,Priority,CreatedAt DESC);
CREATE INDEX IX_Incidents_AssigneeStatus ON dbo.Incidents(AssignedWorkerId,Status);
CREATE INDEX IX_Incidents_RequesterCreated ON dbo.Incidents(RequesterWorkerId,CreatedAt DESC);
CREATE INDEX IX_Assets_DepartmentStatus ON dbo.Assets(DepartmentId,Status);
CREATE INDEX IX_Notifications_UserUnread ON dbo.Notifications(UserId,ReadAt,CreatedAt DESC);
CREATE UNIQUE INDEX UX_AutomationRuns_ExternalEventId ON dbo.AutomationRuns(ExternalEventId) WHERE ExternalEventId IS NOT NULL;
CREATE UNIQUE INDEX UX_Ratings_UserIncident ON dbo.Ratings(IncidentId,UserId);
GO


