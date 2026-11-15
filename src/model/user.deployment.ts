import pool from "../config/postgresDb.js";

export interface CreateDeploymentInstanceInput {
    project_id: string | number | (string | number)[] | undefined;
    image_id: string | number;
    cloud_provider: string;
    region: string;
    provider_service?: string | null;
    status: string;
    hostname?: string | null;
    deployment_url?: string | null;
    provider_resource_id?: string | null;
    provider_metadata?: Record<string, any>;
}

export interface DeploymentInstanceRecord {
    id: string;
    project_id: string;
    image_id: string;
    cloud_provider: string;
    region: string;
    provider_service: string | null;
    status: string;
    hostname: string | null;
    deployment_url: string | null;
    provider_resource_id: string | null;
    provider_metadata: Record<string, any>;
    created_at: Date;
    updated_at: Date;
}

export const CreateDeploymentInstance = async (
    data: CreateDeploymentInstanceInput
): Promise<string> => {
    const projectId = Array.isArray(data.project_id) ? data.project_id[0] : data.project_id;
    if (!projectId) {
        throw new Error("project_id is required to create a deployment instance");
    }

    const result = await pool.query<{ id: string }>(
        `
        INSERT INTO deployment_instances (
            project_id,
            image_id,
            cloud_provider,
            region,
            provider_service,
            status,
            hostname,
            deployment_url,
            provider_resource_id,
            provider_metadata
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        RETURNING id
        `,
        [
            projectId,
            data.image_id,
            data.cloud_provider,
            data.region,
            data.provider_service ?? null,
            data.status,
            data.hostname ?? null,
            data.deployment_url ?? null,
            data.provider_resource_id ?? null,
            JSON.stringify(data.provider_metadata ?? {})
        ]
    );

    if (!result.rows[0]?.id) {
        throw new Error("Failed to create deployment instance: no ID returned from database");
    }

    return String(result.rows[0].id);
};

export const get_all_deployment_instace = async (id: string | string[] | undefined): Promise<DeploymentInstanceRecord[]> => {
    const pid = Array.isArray(id) ? id[0] : id;
    const result = await pool.query<DeploymentInstanceRecord>(
        `select * from deployment_instances where project_id=$1 ORDER BY id DESC`, [pid]
    );
    return result.rows;
};

export const get_all_deployment_instace_AWS = async (id: string | string[] | undefined, provider_name: string): Promise<DeploymentInstanceRecord | undefined> => {
    const pid = Array.isArray(id) ? id[0] : id;
    const result = await pool.query<DeploymentInstanceRecord>(
        `select * from deployment_instances where project_id=$1 and cloud_provider=$2 ORDER BY id DESC LIMIT 1`, [pid, provider_name]
    );
    return result.rows[0];
};

export const update_Deployment_instance = async (
    id: string | number,
    taskDefinition: string | undefined,
    serviceArn: string | undefined,
    imageId: number | string
): Promise<DeploymentInstanceRecord | undefined> => {
    const result = await pool.query<DeploymentInstanceRecord>(
        `
        UPDATE deployment_instances
        SET
            image_id = $1,
            provider_resource_id = $2,
            provider_metadata =
                jsonb_set(
                    COALESCE(provider_metadata, '{}'::jsonb),
                    '{taskDefinition}',
                    to_jsonb($3::text)
                ),
            status = 'RUNNING',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $4
        RETURNING *
        `,
        [
            imageId,
            serviceArn,
            taskDefinition,
            id
        ]
    );

    return result.rows[0];
};