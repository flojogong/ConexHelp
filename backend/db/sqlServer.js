const sql = require("mssql");
const config = require("../config");

let poolPromise;
function connect() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool({
      server: config.sql.server, port: config.sql.port, database: config.sql.database,
      user: config.sql.user, password: config.sql.password,
      options: { encrypt: config.sql.encrypt, trustServerCertificate: config.sql.trustServerCertificate, enableArithAbort: true },
      pool: { max: 10, min: 0, idleTimeoutMillis: 30000 }, requestTimeout: 15000, connectionTimeout: 15000
    }).connect().catch((error) => { poolPromise = null; throw error; });
  }
  return poolPromise;
}
async function run(text, parameters = {}) {
  const pool = await connect(), request = pool.request();
  Object.entries(parameters).forEach(([name, value]) => request.input(name, value));
  return request.query(text);
}
async function close() {
  if (!poolPromise) return;
  const pool = await poolPromise; poolPromise = null; await pool.close();
}
module.exports = { sql, connect, run, close };
