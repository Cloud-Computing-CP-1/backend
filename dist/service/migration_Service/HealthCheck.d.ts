export type CloudProviderStatus = "HEALTHY" | "DEGRADED" | "UNHEALTHY" | "DISABLED" | "UNKNOWN";
export interface ProviderHealthResult {
    provider: "AWS" | "GCP" | "AZURE" | string;
    status: CloudProviderStatus;
    enabled: boolean;
    error: string | null;
    checkedAt?: string;
    details?: Record<string, any>;
}
/**
 * Check AWS health using the existing ECS client.
 * Verifies credentials, ECS cluster status, and API access.
 */
export declare function checkAWSHealth(isEnabled?: boolean): Promise<ProviderHealthResult>;
/**
 * Check GCP health using Google Cloud Run ServicesClient.
 * Verifies authentication, API accessibility, and project availability without hardcoding a single service.
 */
export declare function checkGCPHealth(isEnabled?: boolean): Promise<ProviderHealthResult>;
/**
 * Check Azure health based on environment configuration.
 */
export declare function checkAzureHealth(isEnabled?: boolean): Promise<ProviderHealthResult>;
/**
 * Run health checks for all cloud providers simultaneously.
 */
export declare function checkAllCloudsHealth(dbProviders?: Array<{
    provider_name: string;
    is_enabled: boolean;
}>): Promise<Record<string, ProviderHealthResult>>;
/**
 * Verifies whether a cloud provider's infrastructure is ACTUALLY dead or alive,
 * independent of whether it is toggled on/off in the database.
 */
export declare function isCloudReallyDead(providerName: string): Promise<{
    isDead: boolean;
    status: CloudProviderStatus;
    reason: string;
    clusterStatus?: string | undefined;
    details?: Record<string, any> | undefined;
}>;
//# sourceMappingURL=HealthCheck.d.ts.map