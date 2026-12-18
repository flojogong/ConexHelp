const express=require("express");
const helmet=require("helmet");
const {rateLimit}=require("express-rate-limit");
const path=require("path");
const fs=require("node:fs/promises");
const config=require("./backend/config");
const authRoutes=require("./backend/routes/auth");
const incidentRoutes=require("./backend/routes/incidents");
const resourceRoutes=require("./backend/routes/resources");
const systemRoutes=require("./backend/routes/system");
const makeRoutes=require("./backend/routes/make");
const {authenticate}=require("./backend/middleware/auth");
const idempotency=require("./backend/middleware/idempotency");
const requestContext=require("./backend/middleware/requestContext");
const {notFound,errorHandler}=require("./backend/middleware/errors");
const repo=require("./backend/services/repository");
const swaggerUi=require("swagger-ui-express");
const openapi=require("./docs/openapi.json");

function createApp(){
  const app=express();
  app.disable("x-powered-by");
  app.locals.idempotency=new Map();
  app.use(requestContext);
  app.use(helmet({
    contentSecurityPolicy:{directives:{
      defaultSrc:["'self'"],scriptSrc:["'self'","'unsafe-inline'"],styleSrc:["'self'","'unsafe-inline'","https://fonts.googleapis.com"],
      imgSrc:["'self'","data:"],connectSrc:["'self'"],fontSrc:["'self'","https://fonts.gstatic.com"],objectSrc:["'none'"],
      frameAncestors:["'none'"],baseUri:["'self'"],formAction:["'self'"]
    }}
  }));
  app.use(express.json({limit:"40kb",strict:true}));
  app.use(express.urlencoded({extended:false,limit:"20kb"}));
  if(config.corsOrigin){
    app.use((req,res,next)=>{
      const origin=req.get("origin");
      if(origin===config.corsOrigin){res.set("Access-Control-Allow-Origin",origin);res.set("Vary","Origin");res.set("Access-Control-Allow-Headers","Authorization,Content-Type,Idempotency-Key,X-Make-Secret");res.set("Access-Control-Allow-Methods","GET,POST,PATCH,PUT,DELETE,OPTIONS");}
      if(req.method==="OPTIONS")return res.sendStatus(origin===config.corsOrigin?204:403);
      next();
    });
  }
  app.get("/api/estado",(req,res)=>res.status(200).json({aplicacion:"CONEX HELP",estado:"servidor activo",modo:config.dbMode}));
  app.use("/api/docs",swaggerUi.serve,swaggerUi.setup(openapi,{customSiteTitle:"CONEX HELP API · Swagger"}));
  app.get("/api/openapi.json",(req,res)=>res.json(openapi));
  app.use("/api/integraciones/make",makeRoutes);

  const api=express.Router();
  api.use(rateLimit({windowMs:60000,limit:120,standardHeaders:"draft-8",legacyHeaders:false}));
  api.use("/auth",authRoutes);
  api.use(authenticate);
  api.use(idempotency);
  api.use("/incidencias",incidentRoutes);
  api.use("/",resourceRoutes);
  api.use("/",systemRoutes);
  api.use((req,res)=>res.status(404).json({error:"Ruta API no encontrada.",requestId:req.id}));
  app.use("/api",api);

  app.use(express.static(path.join(__dirname,"public"),{fallthrough:true}));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

async function start(){
  if(!repo.isDemo()){
    await require("./backend/db/sqlServer").connect();
  }
  const app=createApp();
  const server=app.listen(config.port,()=>console.log("CONEX HELP backend en http://localhost:"+config.port+" (modo "+config.dbMode+")"));
  const shutdown=async()=>{server.close(async()=>{if(!repo.isDemo())await require("./backend/db/sqlServer").close();process.exit(0);});};
  process.once("SIGINT",shutdown);process.once("SIGTERM",shutdown);
  return server;
}
if(require.main===module)start().catch((error)=>{
  console.error("No se pudo iniciar CONEX HELP:",error.message);
  if(error.code==="EADDRINUSE")console.error("El puerto "+require("./backend/config").port+" ya está en uso. Cierra la otra ventana del servidor o cambia PORT en .env.");
  process.exitCode=1;
});
module.exports={createApp,start};

