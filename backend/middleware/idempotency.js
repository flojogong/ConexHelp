const crypto=require("node:crypto");
const HttpError=require("../utils/HttpError");
const repository=require("../services/repository");
const cacheTtl=24*60*60*1000;

async function idempotency(req,res,next){
  if(!["POST","PATCH","PUT","DELETE"].includes(req.method))return next();
  const key=req.get("Idempotency-Key");
  if(!key)return next(new HttpError(400,"Incluye un Idempotency-Key único en las operaciones de escritura.","IDEMPOTENCY_KEY_REQUIRED"));
  if(key.length>120||!/^[a-zA-Z0-9._:-]+$/.test(key))return next(new HttpError(400,"Idempotency-Key no es válido.","INVALID_IDEMPOTENCY_KEY"));
  const userId=req.user?.sub||"system",route=req.originalUrl;
  const cache=req.app.locals.idempotency,now=Date.now();
  for(const [k,v] of cache)if(v.expiresAt<=now)cache.delete(k);
  const cacheKey=userId+":"+req.method+":"+route+":"+key;
  const persistentKey=crypto.createHash("sha256").update(cacheKey).digest("hex");
  let old=cache.get(cacheKey);
  if(!repository.isDemo()){
    const record=await repository.reserveIdempotency(persistentKey,userId,req.method,route);
    if(record){
      if(record.status===102)return next(new HttpError(409,"La misma solicitud todavía está en curso.","REQUEST_IN_PROGRESS"));
      try{old={status:record.status,body:JSON.parse(record.body)};}catch{old=null;}
    }
  }
  if(old){res.set("Idempotency-Replayed","true");return res.status(old.status).json(old.body);}
  if(repository.isDemo())cache.set(cacheKey,{status:102,body:null,expiresAt:now+cacheTtl});
  const originalJson=res.json.bind(res);
  res.json=(body)=>{
    if(repository.isDemo()){
      if(cache.size>5000)cache.clear();
      cache.set(cacheKey,{status:res.statusCode,body,expiresAt:now+cacheTtl});
    }else{
      repository.finishIdempotency(persistentKey,userId,req.method,route,res.statusCode,body).catch(()=>{});
    }
    return originalJson(body);
  };
  next();
}
module.exports=idempotency;
