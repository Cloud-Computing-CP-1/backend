import pool from "../config/postgresDb.js";
async function main() {
    const tables = await pool.query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public'
  `);
    console.log("Tables:", tables.rows.map(r => r.table_name));
    for (const table of tables.rows) {
        const cols = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = $1
    `, [table.table_name]);
        console.log(`Table ${table.table_name} columns:`, cols.rows.map(c => c.column_name));
    }
    await pool.end();
}
main().catch(console.error);
//# sourceMappingURL=inspect_tables.js.map