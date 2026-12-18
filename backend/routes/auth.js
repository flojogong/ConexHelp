const express = require("express");
const { rateLimit } = require("express-rate-limit");
const repo = require("../services/repository");
const config = require("../config");
const HttpError = require("../utils/HttpError");
const { verifyPassword } = require("../utils/passwords");
const { signToken } = require("../utils/tokens");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Demasiados intentos. Espera unos minutos." } });

router.post("/login", loginLimit, async (req, res, next) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 1 || password.length > 200) {
      throw new HttpError(400, "Introduce un correo y una contraseña válidos.");
    }
    const user = await repo.findUserByEmail(email);
    const valid = user && await verifyPassword(password, user.passwordHash);
    if (!valid) throw new HttpError(401, "Correo o contraseña incorrectos.", "INVALID_CREDENTIALS");
    const token = signToken({ sub: user.id, role: user.role, workerId: user.workerId, technicianId:user.technicianId||null, email: user.email }, config.jwtSecret, config.jwtExpiresInSeconds);
    await repo.audit(user.id, "login", "users", user.id);
    return res.status(200).json({
      token, tokenType: "Bearer", expiresIn: config.jwtExpiresInSeconds,
      user: { id: user.id, name: user.fullName, email: user.email, role: user.role, workerId: user.workerId, technicianId:user.technicianId||null, departmentId: user.departmentId, supportLevelId:user.supportLevelId||null }
    });
  } catch (error) { next(error); }
});

router.get("/me", authenticate, async (req, res, next) => {
  try {
    const user = await repo.findUserByEmail(req.user.email);
    if (!user) throw new HttpError(401, "La sesión ya no es válida.");
    res.json({ id: user.id, name: user.fullName, email: user.email, role: user.role, workerId: user.workerId, departmentId: user.departmentId, supportLevelId:user.supportLevelId||null });
  } catch (error) { next(error); }
});

module.exports = router;
