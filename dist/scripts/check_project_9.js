import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import pool from "../config/postgresDb.js";
import { getCurrentimageRuning_ } from "../model/users.projects.js";
async function main() {
    const p9 = await pool.query("SELECT * FROM projects WHERE id = 9");
    console.log("Project 9:", p9.rows);
    const imageDetails = await getCurrentimageRuning_("9");
    console.log("Current image running for project 9:", imageDetails);
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
//# sourceMappingURL=check_project_9.js.map