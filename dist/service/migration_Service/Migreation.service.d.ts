import { type ProviderHealthResult } from "./HealthCheck.js";
export interface MigrationMessage {
    event: "MIGRATION_FAILOVER";
    type: "MIGRATION";
    migrationEventId: string;
    projectId: number;
    sourceProvider: string;
    targetProvider: string;
    currentImageId: number;
    hostname: string;
    timestamp: string;
}
export interface ProjectValidationResult {
    valid: boolean;
    reason?: string;
    project?: any;
    image?: any;
    hostname?: string;
}
export interface MigrationPlanResult {
    success: boolean;
    message: string;
    disabledProvider?: string;
    targetProvider?: string;
    healthSummary?: Record<string, ProviderHealthResult>;
    totalAffectedProjects: number;
    enqueuedProjects: Array<{
        projectId: number;
        projectName: string;
        targetProvider: string;
        hostname: string;
        messageId?: string | undefined;
    }>;
    skippedProjects: Array<{
        projectId: number;
        reason: string;
    }>;
}
export interface SyncDnsResult {
    provider: "AWS" | "GCP";
    recordType: "CNAME" | "A";
    hostname: string;
    target: string;
    deletedConflictingRecords: Array<{
        id: string;
        type: string;
        name: string;
        content: string;
    }>;
    record: any;
    verified: boolean;
}
export declare function isProjectLocked(projectId: number): boolean;
export declare function lockProject(projectId: number): void;
export declare function unlockProject(projectId: number): void;
/**
 * Reusable Cloudflare DNS synchronization helper.
 * Handles switching between AWS (CNAME) and GCP (A record),
 * removes conflicting records, updates/creates the desired record, and verifies it.
 */
export declare function syncCloudflareDns(hostname: string, cloudProvider?: "AWS" | "GCP" | string, customTarget?: string): Promise<SyncDnsResult>;
export declare class DeploymentMigeation {
    /**
     * Health-checks all clouds, validates affected projects, and publishes eligible projects to SQS.
     * Triggered when an administrator switches OFF a cloud provider or on outage detection.
     */
    static HeathCheck_Of_Clouds(disabledProviderName?: string, options?: {
        force?: boolean;
    }): Promise<MigrationPlanResult>;
    /**
     * Validates project eligibility for migration.
     */
    private static validateProjectForMigration;
    /**
     * Sequential migration deployment executor.
     * Processes a single migration message, deploys the project to target cloud,
     * verifies health, updates PostgreSQL, and synchronizes Cloudflare DNS.
     */
    static processMigrationMessage(payload: MigrationMessage): Promise<any>;
    /**
     * SQS Consumer helper: pulls messages sequentially, processes migrations,
     * and deletes messages ONLY after successful execution.
     */
    static consumeMigrationQueue(maxMessages?: number): Promise<{
        processed: number;
        successCount: number;
        errorCount: number;
        results: any[];
    }>;
}
export declare const DeploymentMigration: typeof DeploymentMigeation;
//# sourceMappingURL=Migreation.service.d.ts.map