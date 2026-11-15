import "dotenv/config";
import pg, { Pool } from "pg";
const connectionString = (process.env.DATABASE_URL || "").trim();
const pool = new Pool({
    connectionString: connectionString || undefined,
    password: process.env.DB_PASSWORD || "admin",
    user: process.env.DB_USER || "postgres",
    host: process.env.DB_HOST || "localhost",
    database: process.env.DB_NAME || "mydb",
    port: Number(process.env.DB_PORT) || 5432,
});
export default pool;
//# sourceMappingURL=postgresDb.js.map