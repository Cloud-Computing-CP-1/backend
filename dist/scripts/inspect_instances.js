import pool from "../config/postgresDb.js";
async function main() {
    const users = await pool.query("SELECT * FROM users");
    console.log("Users:", users.rows);
    const gh = await pool.query("SELECT id, user_id, username FROM github_accounts");
    console.log("GitHub accounts:", gh.rows);
    await pool.end();
}
main().catch(console.error);
//# sourceMappingURL=inspect_instances.js.map