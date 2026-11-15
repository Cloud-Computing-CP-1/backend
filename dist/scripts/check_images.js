import pool from "../config/postgresDb.js";
async function main() {
    const res = await pool.query("SELECT * FROM deployed_image ORDER BY id ASC");
    console.log("All deployed_image rows:");
    console.log(JSON.stringify(res.rows, null, 2));
    await pool.end();
}
main().catch(console.error);
//# sourceMappingURL=check_images.js.map