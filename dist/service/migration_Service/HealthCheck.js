import { ECSClient, DescribeClustersCommand, } from "@aws-sdk/client-ecs";
import { ServicesClient } from "@google-cloud/run";
import { validateGcpCredentials } from "../GCPDeploymentService/gcpClient.js";
import pool from "../../config/postgresDb.js";
function getEcsClient() {
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
    const region = process.env.AWS_REGION || "ap-south-1";
    if (accessKeyId && secretAccessKey) {
        return new ECSClient({
            region,
            credentials: {
                accessKeyId,
                secretAccessKey,
            },
        });
    }
    return new ECSClient({ region });
}
let cachedGcpRunClient = null;
function getGcpRunClient() {
    if (!cachedGcpRunClient) {
        cachedGcpRunClient = new ServicesClient();
    }
    return cachedGcpRunClient;
}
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
    // Support simulated outage for testing failover without breaking real infrastructure
    if (process.env.SIMULATE_AWS_OUTAGE === "true") {
        return {
            provider: "AWS",
            status: "UNHEALTHY",
            enabled: true,
            error: "ECS cluster status is INACTIVE (SIMULATED OUTAGE: Cluster is Dead)",
            checkedAt: new Date().toISOString(),
            details: {
                clusterName: process.env.AWS_ECS_CLUSTER || "deployforge-cluster",
                clusterStatus: "INACTIVE",
                activeServicesCount: 0,
                runningTasksCount: 0,
                simulated: true,
            },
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
        const client = getEcsClient();
        const response = await withTimeout(client.send(new DescribeClustersCommand({ clusters: [clusterName] })), 5000, "AWS ECS health check timed out after 5000ms");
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
    // Support simulated outage for testing failover without breaking real infrastructure
    if (process.env.SIMULATE_GCP_OUTAGE === "true") {
        return {
            provider: "GCP",
            status: "UNHEALTHY",
            enabled: true,
            error: "GCP Cloud Run API unreachable (SIMULATED OUTAGE: Service Unavailable)",
            checkedAt: new Date().toISOString(),
            details: {
                projectId: process.env.GCP_PROJECT_ID || "my-project-deployforge-gcp",
                region: process.env.GCP_REGION || "asia-south1",
                apiAccessible: false,
                discoveredServicesCount: 0,
                simulated: true,
            },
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
        const [services] = await withTimeout(getGcpRunClient().listServices({ parent, pageSize: 1 }), 5000, "GCP Cloud Run health check timed out after 5000ms");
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
/**
 * Verifies whether a cloud provider's infrastructure is ACTUALLY dead or alive,
 * independent of whether it is toggled on/off in the database.
 */
export async function isCloudReallyDead(providerName) {
    const provider = String(providerName || "").toUpperCase();
    if (provider === "AWS") {
        if (process.env.SIMULATE_AWS_OUTAGE === "true") {
            return {
                isDead: true,
                status: "UNHEALTHY",
                clusterStatus: "INACTIVE",
                reason: "AWS ECS cluster is INACTIVE (SIMULATED OUTAGE: Cluster is Dead)",
                details: { simulated: true },
            };
        }
        try {
            const clusterName = process.env.AWS_ECS_CLUSTER || "deployforge-cluster";
            const client = getEcsClient();
            const response = await withTimeout(client.send(new DescribeClustersCommand({ clusters: [clusterName] })), 5000, "AWS ECS health check timed out after 5000ms");
            const cluster = response.clusters?.[0];
            if (!cluster) {
                return {
                    isDead: true,
                    status: "DEGRADED",
                    reason: `ECS cluster "${clusterName}" not found in AWS`,
                };
            }
            if (cluster.status === "ACTIVE") {
                return {
                    isDead: false,
                    status: "HEALTHY",
                    clusterStatus: cluster.status,
                    reason: `AWS ECS cluster "${clusterName}" is ACTIVE and healthy`,
                    details: {
                        activeServicesCount: cluster.activeServicesCount,
                        runningTasksCount: cluster.runningTasksCount,
                    },
                };
            }
            return {
                isDead: true,
                status: cluster.status === "INACTIVE" || cluster.status === "FAILED" ? "UNHEALTHY" : "DEGRADED",
                clusterStatus: cluster.status,
                reason: `AWS ECS cluster status is ${cluster.status}`,
            };
        }
        catch (error) {
            return {
                isDead: true,
                status: "UNHEALTHY",
                reason: `AWS ECS unreachable: ${error.message || "Unknown error"}`,
            };
        }
    }
    if (provider === "GCP") {
        if (process.env.SIMULATE_GCP_OUTAGE === "true") {
            return {
                isDead: true,
                status: "UNHEALTHY",
                reason: "GCP Cloud Run API unreachable (SIMULATED OUTAGE: Service Unavailable)",
                details: { simulated: true },
            };
        }
        try {
            const credCheck = validateGcpCredentials();
            if (!credCheck.valid) {
                return {
                    isDead: true,
                    status: "UNHEALTHY",
                    reason: credCheck.message || "Invalid GCP credentials",
                };
            }
            const projectId = process.env.GCP_PROJECT_ID || "my-project-deployforge-gcp";
            const region = process.env.GCP_REGION || "asia-south1";
            const parent = `projects/${projectId}/locations/${region}`;
            const [services] = await withTimeout(getGcpRunClient().listServices({ parent, pageSize: 1 }), 5000, "GCP Cloud Run health check timed out after 5000ms");
            return {
                isDead: false,
                status: "HEALTHY",
                reason: "GCP Cloud Run API is accessible and healthy",
                details: { serviceCount: services?.length ?? 0 },
            };
        }
        catch (error) {
            return {
                isDead: true,
                status: "UNHEALTHY",
                reason: `GCP Cloud Run unreachable: ${error.message || "Unknown error"}`,
            };
        }
    }
    return {
        isDead: false,
        status: "UNKNOWN",
        reason: `Provider ${provider} physical check not configured`,
    };
}
//# sourceMappingURL=HealthCheck.js.map