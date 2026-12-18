require("dotenv").config();

const config = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 3000,
  dbMode: (process.env.DB_MODE || "demo").toLowerCase(),
  jwtSecret: process.env.JWT_SECRET || require("node:crypto").randomBytes(48).toString("hex"),
  jwtExpiresInSeconds: Number(process.env.JWT_EXPIRES_IN_SECONDS) || 28800,
  sql: {
    server: process.env.SQL_SERVER,
    port: Number(process.env.SQL_PORT) || 1433,
    database: process.env.SQL_DATABASE || "ConexHelp",
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    encrypt: process.env.SQL_ENCRYPT !== "false",
    trustServerCertificate: process.env.SQL_TRUST_SERVER_CERTIFICATE === "true"
  },
  makeEnabled: process.env.MAKE_ENABLED === "true",
  makeSecret: process.env.MAKE_WEBHOOK_SECRET || "",
  demoResetEnabled: process.env.DEMO_RESET_ENABLED !== "false",
  corsOrigin: process.env.CORS_ORIGIN || ""
};

if (!["demo", "sqlserver"].includes(config.dbMode)) {
  throw new Error("DB_MODE debe ser demo o sqlserver.");
}
if (config.nodeEnv === "production" && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET es obligatorio en producción.");
}
if (config.nodeEnv === "production" && (process.env.JWT_SECRET || "").length < 32) {
  throw new Error("JWT_SECRET debe tener al menos 32 caracteres en producción.");
}
if (config.dbMode === "sqlserver" &&
  (!config.sql.server || !config.sql.database || !config.sql.user || !config.sql.password)) {
  throw new Error("Faltan las variables de conexión SQL Server.");
}

module.exports = Object.freeze(config);
