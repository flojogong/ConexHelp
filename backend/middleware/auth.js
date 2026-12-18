const HttpError = require("../utils/HttpError");
const { verifyToken } = require("../utils/tokens");
const config = require("../config");
const repository = require("../services/repository");

async function authenticate(req, res, next) {
  const header = req.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  const tokenUser = match && verifyToken(match[1], config.jwtSecret);
  if (!tokenUser) return next(new HttpError(401, "Inicia sesión para continuar.", "UNAUTHENTICATED"));
  try {
    const activeUser=await repository.findUserByEmail(tokenUser.email||"");
    if(!activeUser||activeUser.id!==tokenUser.sub)return next(new HttpError(401,"La cuenta ya no está activa o la sesión fue revocada.","UNAUTHENTICATED"));
    req.user={...tokenUser,role:activeUser.role,workerId:activeUser.workerId,technicianId:activeUser.technicianId||null,email:activeUser.email};
    next();
  } catch(error) { next(error); }
}

function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, "Tu perfil no tiene permiso para esta operación.", "FORBIDDEN"));
    }
    next();
  };
}

module.exports = { authenticate, allowRoles };
