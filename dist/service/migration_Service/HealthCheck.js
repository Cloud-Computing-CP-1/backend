import { ECSClient, DescribeClustersCommand, } from "@aws-sdk/client-ecs";
import { ServicesClient } from "@google-cloud/run";
import { validateGcpCredentials } from "../GCPDeploymentService/gcpClient.js";
import pool from "../../config/postgresDb.js";
const ecs = new ECSClient({
    region: process.env.AWS_REGION || "ap-south-1",
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
    },
});
const gcpRunClient = new ServicesClient();
/**
 * Timeout helper preventing health checks from hanging indefinitely.
 */
function withTimeout(promise, ms, errorMsg) {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error(errorMsg)), ms)),
    ]);
}
/**
 * Check AWS health using the existing ECS client.
 * Verifies credentials, ECS cluster status, and API access.
 */
export async function checkAWSHealth(isEnabled = true) {
    if (!isEnabled) {
        return {
            provider: "AWS",
            status: "DISABLED",
            enabled: false,
            error: null,
            checkedAt: new Date().toISOString(),
        };
    }
    try {
        if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
            return {
                provider: "AWS",
                status: "UNHEALTHY",
                enabled: true,
                error: "AWS credentials not configured in environment",
                checkedAt: new Date().toISOString(),
            };
        }
        const clusterName = process.env.AWS_ECS_CLUSTER || "deployforge-cluster";
        const response = await withTimeout(ecs.send(new DescribeClustersCommand({ clusters: [clusterName] })), 5000, "AWS ECS health check timed out after 5000ms");
        const cluster = response.clusters?.[0];
        if (!cluster) {
            return {
                provider: "AWS",
                status: "DEGRADED",
                enabled: true,
                error: `ECS cluster "${clusterName}" not found`,
                checkedAt: new Date().toISOString(),
            };
        }
        const isHealthy = cluster.status === "ACTIVE";
        return {
            provider: "AWS",
            status: isHealthy ? "HEALTHY" : cluster.status === "INACTIVE" ? "UNHEALTHY" : "DEGRADED",
            enabled: true,
            error: isHealthy ? null : `ECS cluster status is ${cluster.status}`,
            checkedAt: new Date().toISOString(),
            details: {
                clusterName: cluster.clusterName,
                clusterStatus: cluster.status,
                activeServicesCount: cluster.activeServicesCount,
                runningTasksCount: cluster.runningTasksCount,
            },
        };
    }
    catch (error) {
        console.error("[HealthCheck] AWS check failed:", error?.message || error);
        return {
            provider: "AWS",
            status: "UNHEALTHY",
            enabled: true,
            error: error?.message || "AWS ECS health check failed",
            checkedAt: new Date().toISOString(),
        };
    }
}
/**
 * Check GCP health using Google Cloud Run ServicesClient.
 * Verifies authentication, API accessibility, and project availability without hardcoding a single service.
 */
export async function checkGCPHealth(isEnabled = true) {
    if (!isEnabled) {
        return {
            provider: "GCP",
            status: "DISABLED",
            enabled: false,
            error: null,
            checkedAt: new Date().toISOString(),
        };
    }
    try {
        const credCheck = validateGcpCredentials();
        if (!credCheck.valid) {
            return {
                provider: "GCP",
                status: "UNHEALTHY",
                enabled: true,
                error: credCheck.message || "Invalid GCP credentials",
                checkedAt: new Date().toISOString(),
            };
        }
        const projectId = process.env.GCP_PROJECT_ID || "my-project-deployforge-gcp";
        const region = process.env.GCP_REGION || "asia-south1";
        const parent = `projects/${projectId}/locations/${region}`;
        // List up to 1 service to confirm Cloud Run API readiness
        const [services] = await withTimeout(gcpRunClient.listServices({ parent, pageSize: 1 }), 5000, "GCP Cloud Run health check timed out after 5000ms");
        return {
            provider: "GCP",
            status: "HEALTHY",
            enabled: true,
            error: null,
            checkedAt: new Date().toISOString(),
            details: {
                projectId,
                region,
                apiAccessible: true,
                discoveredServicesCount: services?.length ?? 0,
            },
        };
    }
    catch (error) {
        console.error("[HealthCheck] GCP check failed:", error?.message || error);
        return {
            provider: "GCP",
            status: "UNHEALTHY",
            enabled: true,
            error: error?.message || "GCP Cloud Run health check failed",
            checkedAt: new Date().toISOString(),
        };
    }
}
/**
 * Check Azure health based on environment configuration.
 */
export async function checkAzureHealth(isEnabled = true) {
    if (!isEnabled) {
        return {
            provider: "AZURE",
            status: "DISABLED",
            enabled: false,
            error: null,
            checkedAt: new Date().toISOString(),
        };
    }
    const hasAzureConfig = Boolean(process.env.AZURE_SUBSCRIPTION_ID ||
        process.env.AZURE_TENANT_ID ||
        process.env.AZURE_CLIENT_ID);
    if (!hasAzureConfig) {
        return {
            provider: "AZURE",
            status: "UNKNOWN",
            enabled: true,
            error: "Azure credentials not configured in environment",
            checkedAt: new Date().toISOString(),
        };
    }
    return {
        provider: "AZURE",
        status: "HEALTHY",
        enabled: true,
        error: null,
        checkedAt: new Date().toISOString(),
    };
}
/**
 * Run health checks for all cloud providers simultaneously.
 */
export async function checkAllCloudsHealth(dbProviders) {
    let providers = dbProviders;
    if (!providers) {
        try {
            const result = await pool.query(`SELECT provider_name, is_enabled FROM cloud_providers`);
            providers = result.rows;
        }
        catch {
            providers = [
                { provider_name: "AWS", is_enabled: true },
                { provider_name: "GCP", is_enabled: true },
                { provider_name: "AZURE", is_enabled: false },
            ];
        }
    }
    const providerMap = new Map();
    for (const p of providers) {
        providerMap.set(p.provider_name.toUpperCase(), Boolean(p.is_enabled));
    }
    const awsEnabled = providerMap.get("AWS") ?? true;
    const gcpEnabled = providerMap.get("GCP") ?? true;
    const azureEnabled = providerMap.get("AZURE") ?? false;
    const [awsResult, gcpResult, azureResult] = await Promise.all([
        checkAWSHealth(awsEnabled),
        checkGCPHealth(gcpEnabled),
        checkAzureHealth(azureEnabled),
    ]);
    return {
        AWS: awsResult,
        GCP: gcpResult,
        AZURE: azureResult,
    };
}
//# sourceMappingURL=HealthCheck.js.map