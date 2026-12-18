const HttpError = require("../utils/HttpError");

function notFound(req, res, next) {
  next(new HttpError(404, "No se encontró el recurso solicitado.", "NOT_FOUND"));
}

function errorHandler(error, req, res, next) {
  const status = Number(error.status) || (error.type === "entity.parse.failed" ? 400 : 500);
  if (status === 500) {
    // Solo se deja constancia del tipo de operación, nunca del cuerpo recibido.
    console.error("Error interno:", req.method, req.path);
  }
  res.status(status).json({
    error: status >= 500 ? "Se produjo un error interno." : error.message,
    code: error.code || "REQUEST_ERROR",
    requestId: req.id
  });
}

module.exports = { notFound, errorHandler };
