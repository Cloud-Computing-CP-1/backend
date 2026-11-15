import type { DeploymentInput } from "../Cloud_Provider/strategies/CloudProviderStrategy.js";
export declare class ECSService {
    registerTaskDefinition(input: DeploymentInput): Promise<string>;
    getService(serviceName: string, cluster?: string): Promise<import("@aws-sdk/client-ecs").Service | null>;
    createService(input: DeploymentInput, TargetGroupArn: string, taskDefinitionArn: string): Promise<{
        serviceArn: string;
        serviceName: string;
    }>;
    updateService(serviceName: string, taskDefinitionArn: string): Promise<{
        serviceArn: string;
    }>;
    waitUntilHealthy(): Promise<void>;
}
//# sourceMappingURL=ECSService.d.ts.map