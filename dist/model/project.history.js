import pool from "../config/postgresDb.js";
export const create_deployment_history = async (deployment_instance_id, project_id, image_id, cloud_provider_name, task_definition) => {
    const pid = Array.isArray(project_id) ? project_id[0] : project_id;
    const result = await pool.query(`INSERT INTO deployment_instence_history (
      deployment_instance_id,
      project_id,
      image_id,
      cloud_provider_name,
      task_definition
    ) VALUES ($1, $2, $3, $4, $5)
    RETURNING *`, [
        deployment_instance_id,
        pid,
        image_id,
        cloud_provider_name,
        task_definition
    ]);
    const row = result.rows[0];
    if (!row) {
        throw new Error("Failed to insert deployment history: no row returned");
    }
    return row;
};
export const get_deployment_history_get_all = async () => {
    const result = await pool.query(`
        SELECT
            dih.*,
            di.image_uri,
            di.image_tags,
            di.image_digest,
            COALESCE(
                to_jsonb(dih)->>'created_at',
                inst.created_at::text,
                inst.updated_at::text,
                di.build_completed_at::text,
                di.created_at::text
            ) AS created_at,
            COALESCE(
                to_jsonb(dih)->>'updated_at',
                inst.updated_at::text,
                inst.created_at::text
            ) AS updated_at
        FROM deployment_instence_history dih
        JOIN deployed_image di
            ON dih.image_id = di.id
        LEFT JOIN deployment_instances inst
            ON dih.deployment_instance_id = inst.id
        ORDER BY dih.id DESC
    `);
    return result.rows;
};
export const get_deployment_history_by_project = async (projectId) => {
    const pid = Array.isArray(projectId) ? projectId[0] : projectId;
    const result = await pool.query(`SELECT
            dih.*,
            di.image_uri,
            di.image_tags,
            di.image_digest,
            COALESCE(
                to_jsonb(dih)->>'created_at',
                inst.created_at::text,
                inst.updated_at::text,
                di.build_completed_at::text,
                di.created_at::text
            ) AS created_at,
            COALESCE(
                to_jsonb(dih)->>'updated_at',
                inst.updated_at::text,
                inst.created_at::text
            ) AS updated_at
         FROM deployment_instence_history dih
         JOIN deployed_image di
            ON dih.image_id = di.id
         LEFT JOIN deployment_instances inst
            ON dih.deployment_instance_id = inst.id
         WHERE dih.project_id = $1
         ORDER BY dih.id DESC
        `, [pid]);
    return result.rows;
};
export const Update_deployement_history = async (idOrDeploymentInstanceId, taskDefinition) => {
    const result = await pool.query(`UPDATE deployment_instence_history
         SET task_definition = $1, status = 'RUNNING' 
         WHERE id = (
             SELECT id FROM deployment_instence_history
             WHERE deployment_instance_id = $2 OR id = $2
             ORDER BY id DESC
             LIMIT 1
         )
         RETURNING *`, [taskDefinition, idOrDeploymentInstanceId]);
    return result.rows[0];
};
//# sourceMappingURL=project.history.js.map