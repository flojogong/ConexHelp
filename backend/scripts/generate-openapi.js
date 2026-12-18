const fs=require("node:fs");
const path=require("node:path");
const spec={
 openapi:"3.0.3",
 info:{title:"CONEX HELP API",version:"1.0.0",description:"API REST didáctica para gestión de soporte TIC. El entorno demo conserva sus cambios localmente en un archivo JSON; Make está desactivado por defecto."},
 servers:[{url:"http://localhost:3000",description:"Servidor local"}],
 tags:["Autenticación","Incidencias","Trabajadores","Departamentos","Técnicos","Activos","Conocimiento","Notificaciones","Estadísticas","Automatizaciones","Demostración"].map(name=>({name})),
 components:{
  securitySchemes:{
   bearerAuth:{type:"http",scheme:"bearer",bearerFormat:"JWT",description:"Token de acceso devuelto por POST /api/auth/login."},
   makeSecret:{type:"apiKey",in:"header",name:"X-Make-Secret"}
  },
  parameters:{IdempotencyKey:{name:"Idempotency-Key",in:"header",required:true,schema:{type:"string",maxLength:120},description:"Clave única para reintentar una operación sin duplicarla."}},
  schemas:{
   Login:{type:"object",required:["email","password"],properties:{email:{type:"string",format:"email"},password:{type:"string",format:"password"}}},
   IncidentCreate:{type:"object",required:["departamento","canal","categoria","prioridad","nivel","descripcion"],properties:{departamento:{type:"string",example:"DEP-IT"},canal:{type:"string",enum:["email","whatsapp","web","phone"]},categoria:{type:"string",example:"hardware"},prioridad:{type:"string",enum:["critical","high","medium","low"]},nivel:{type:"string",enum:["L1","L2","L3"]},asunto:{type:"string",maxLength:180},descripcion:{type:"string",maxLength:3000},activoId:{type:"string"},tecnico:{type:"string"}}},
   IncidentUpdate:{type:"object",properties:{statusId:{type:"string",enum:["new","in-progress","waiting-user","resolved","closed"]},priorityId:{type:"string"},categoryId:{type:"string"},supportLevelId:{type:"string"}}},
   WorkerCreate:{type:"object",required:["givenName","surname","email","password","role","departmentId"],properties:{givenName:{type:"string",maxLength:80},surname:{type:"string",maxLength:80},email:{type:"string",format:"email"},password:{type:"string",format:"password",minLength:12},role:{type:"string",enum:["employee","technician","supportManager","administrator"]},departmentId:{type:"string"},jobTitle:{type:"string"},supportLevelId:{type:"string"},specialtyIds:{type:"array",items:{type:"string"}},schedule:{type:"string"},maxConcurrentTickets:{type:"integer",minimum:0}}},
   DepartmentCreate:{type:"object",required:["name"],properties:{name:{type:"string",maxLength:100}}},
   AssetCreate:{type:"object",required:["inventoryCode","type","model","departmentId"],properties:{inventoryCode:{type:"string"},type:{type:"string"},brand:{type:"string"},model:{type:"string"},serialNumber:{type:"string"},processor:{type:"string"},ramGb:{type:"integer"},storageGb:{type:"integer"},operatingSystem:{type:"string"},installedSoftware:{type:"array",items:{type:"string"}},assignedWorkerId:{type:"string"},departmentId:{type:"string"},ipAddress:{type:"string"},status:{type:"string"},acquiredAt:{type:"string",format:"date"}}},
   ArticleCreate:{type:"object",required:["title","description","categoryId"],properties:{title:{type:"string",maxLength:160},description:{type:"string",maxLength:1000},categoryId:{type:"string"},causes:{type:"array",items:{type:"string"}},steps:{type:"array",items:{type:"string"}},commands:{type:"array",items:{type:"string"}},solution:{type:"string"},published:{type:"boolean"}}},
   Assignment:{type:"object",required:["tecnicoId"],properties:{tecnicoId:{type:"string",example:"TEC-001"}}},
   Resolution:{type:"object",required:["resolution"],properties:{resolution:{type:"string",maxLength:2000}}},
   Escalation:{type:"object",required:["nivel"],properties:{nivel:{type:"string",enum:["L1","L2","L3"]}}},
   Rating:{type:"object",required:["score"],properties:{score:{type:"integer",minimum:1,maximum:5},comment:{type:"string",maxLength:1000}}},
   Comment:{type:"object",required:["texto"],properties:{texto:{type:"string",maxLength:2000}}},
   MakeResult:{type:"object",required:["eventId","eventType"],properties:{eventId:{type:"string",maxLength:120},eventType:{type:"string",maxLength:80},incidentId:{type:"string"},statusId:{type:"string"}}},
   DemoReset:{type:"object",required:["confirmacion"],properties:{confirmacion:{type:"string",enum:["RESTAURAR DEMO"]}}},
   Error:{type:"object",properties:{error:{type:"string"},code:{type:"string"},requestId:{type:"string"}}}
  },
  responses:{
   Unauthorized:{description:"Token ausente o inválido.",content:{"application/json":{schema:{$ref:"#/components/schemas/Error"}}}},
   Forbidden:{description:"El rol no tiene permiso.",content:{"application/json":{schema:{$ref:"#/components/schemas/Error"}}}},
   BadRequest:{description:"Solicitud inválida.",content:{"application/json":{schema:{$ref:"#/components/schemas/Error"}}}}
  }
 },
 security:[{bearerAuth:[]}],
 paths:{}
};
function add(path,method,tag,summary,{body,roles,security,status=200,description}={}){
 const op={tags:[tag],summary,description:description||"Operación con autorización y validación de datos.",responses:{}};
 if(method!=="get"&&method!=="delete"&&security!=="make"){op.parameters=[{$ref:"#/components/parameters/IdempotencyKey"}];}
 const pathParams=[...path.matchAll(/\{([^}]+)\}/g)].map((match)=>({name:match[1],in:"path",required:true,schema:{type:"string"}}));if(pathParams.length)op.parameters=[...(op.parameters||[]),...pathParams];
 if(body)op.requestBody={required:true,content:{"application/json":{schema:{$ref:"#/components/schemas/"+body}}}};
 op.responses[String(status)]={description:status===201?"Recurso creado.":status===202?"Solicitud aceptada.":"Operación completada."};
 op.responses["400"]={$ref:"#/components/responses/BadRequest"};
 if(security===false)op.security=[];
 if(security==="make"){op.security=[{makeSecret:[]}];}
 if(roles)op.description+=" Roles: "+roles.join(", ")+".";
 if(!spec.paths[path])spec.paths[path]={};spec.paths[path][method]=op;
}
add("/api/estado","get","Autenticación","Comprobar el estado del servidor",{security:false});
add("/api/auth/login","post","Autenticación","Iniciar sesión",{body:"Login",security:false});
add("/api/auth/me","get","Autenticación","Consultar el usuario de la sesión");
add("/api/incidencias","get","Incidencias","Consultar incidencias visibles para el perfil");
add("/api/incidencias","post","Incidencias","Registrar una incidencia",{body:"IncidentCreate",roles:["employee","supportManager","administrator"],status:201});
add("/api/incidencias/{id}","get","Incidencias","Consultar detalle");
add("/api/incidencias/{id}/historial","get","Incidencias","Consultar comentarios e historial");
add("/api/incidencias/{id}/clasificacion","patch","Incidencias","Actualizar categoría, prioridad o nivel",{body:"IncidentUpdate",roles:["technician","supportManager","administrator"]});
add("/api/incidencias/{id}/estado","patch","Incidencias","Actualizar el estado",{body:"IncidentUpdate",roles:["technician","supportManager","administrator"]});
add("/api/incidencias/{id}/resolucion","patch","Incidencias","Documentar solución y resolver",{body:"Resolution",roles:["technician","supportManager","administrator"]});
add("/api/incidencias/{id}/confirmacion","post","Incidencias","Confirmar solución y cerrar",{body:"Comment",roles:["employee"]});
add("/api/incidencias/{id}/asignacion","post","Incidencias","Asignar o reasignar técnico",{body:"Assignment",roles:["supportManager","administrator"]});
add("/api/incidencias/{id}/tomar","post","Incidencias","Tomar una incidencia abierta sin asignar",{roles:["technician"],description:"El técnico activo se asigna el caso si sigue disponible y dentro de su capacidad."});
add("/api/incidencias/{id}/escalado","post","Incidencias","Escalar de nivel",{body:"Escalation",roles:["technician","supportManager","administrator"]});
add("/api/incidencias/{id}/comentarios","post","Incidencias","Añadir comentario",{body:"Comment",status:201});
add("/api/incidencias/{id}/valoraciones","post","Incidencias","Valorar una incidencia resuelta",{roles:["employee"],status:201});
add("/api/tecnicos/disponibles","get","Técnicos","Consultar técnicos disponibles",{roles:["supportManager","administrator"]});
add("/api/catalogos","get","Departamentos","Consultar catálogos de formulario");
add("/api/tecnicos/carga","get","Técnicos","Consultar carga de trabajo",{roles:["supportManager","administrator"]});
add("/api/trabajadores","get","Trabajadores","Buscar trabajadores",{roles:["supportManager","administrator"]});
add("/api/trabajadores","post","Trabajadores","Crear trabajador y cuenta",{body:"WorkerCreate",roles:["administrator"],status:201});
add("/api/trabajadores/{id}","patch","Trabajadores","Modificar trabajador",{roles:["administrator"]});
add("/api/trabajadores/{id}/certificaciones","get","Trabajadores","Consultar certificaciones",{roles:["supportManager","administrator"]});
add("/api/trabajadores/{id}/certificaciones","post","Trabajadores","Registrar certificación",{roles:["administrator"],status:201});
add("/api/trabajadores/{id}","delete","Trabajadores","Desactivar trabajador",{roles:["administrator"]});
add("/api/departamentos","get","Departamentos","Listar departamentos");
add("/api/departamentos","post","Departamentos","Crear departamento",{body:"DepartmentCreate",roles:["administrator"],status:201});
add("/api/departamentos/{id}","patch","Departamentos","Modificar departamento",{roles:["administrator"]});
add("/api/departamentos/{id}","delete","Departamentos","Desactivar departamento",{roles:["administrator"]});
add("/api/activos","get","Activos","Buscar inventario");
add("/api/activos","post","Activos","Registrar activo",{body:"AssetCreate",roles:["administrator"],status:201});
add("/api/activos/{id}","patch","Activos","Actualizar activo",{roles:["administrator"]});
add("/api/activos/{id}/incidencias","get","Activos","Consultar incidencias del activo");
add("/api/articulos","get","Conocimiento","Buscar artículos por categoría o texto");
add("/api/articulos","post","Conocimiento","Crear artículo",{body:"ArticleCreate",roles:["technician","supportManager","administrator"],status:201});
add("/api/articulos/{id}","get","Conocimiento","Consultar artículo");
add("/api/articulos/{id}","patch","Conocimiento","Editar o publicar artículo",{roles:["technician","supportManager","administrator"]});
add("/api/articulos/desde-incidencia/{incidentId}","post","Conocimiento","Crear borrador desde una incidencia resuelta",{body:"ArticleCreate",roles:["technician","supportManager","administrator"],status:201});
add("/api/notificaciones","get","Notificaciones","Consultar notificaciones propias");
add("/api/notificaciones/{id}/leida","patch","Notificaciones","Marcar notificación como leída");
add("/api/estadisticas","get","Estadísticas","Consultar métricas y SLA");
add("/api/sla","get","Estadísticas","Consultar acuerdos de nivel de servicio");
add("/api/auditoria","get","Estadísticas","Consultar el registro de operaciones",{roles:["administrator"]});
add("/api/automatizaciones/ejecuciones","get","Automatizaciones","Consultar ejecuciones de Make",{roles:["supportManager","administrator"]});
add("/api/integraciones/make/resultados","post","Automatizaciones","Recibir resultado de Make",{body:"MakeResult",security:"make",status:202,description:"Requiere MAKE_ENABLED=true, MAKE_WEBHOOK_SECRET y un evento externo único."});
add("/api/demo/restaurar","post","Demostración","Restaurar datos demo",{body:"DemoReset",roles:["administrator"],description:"Solo administrador; requiere confirmación literal y DEMO_RESET_ENABLED."});
fs.writeFileSync(path.join(__dirname,"..","..","docs","openapi.json"),JSON.stringify(spec,null,2)+"\n","utf8");




