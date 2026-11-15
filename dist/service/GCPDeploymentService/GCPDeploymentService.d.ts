import type { DeploymentInput, Deployment_update_Input, DeploymentResult, Deployment_updateResult } from "../Cloud_Provider/strategies/CloudProviderStrategy.js";
export declare class GCPDeploymentService {
    private cloudRunService;
    private computeService;
    private dockerHubSyncService;
    private extractCleanId;
    private resolveHostname;
    resolveDockerHubImageUri(rawImageUri: string): string;
    deploy(input: DeploymentInput): Promise<DeploymentResult>;
    update(input: Deployment_update_Input): Promise<Deployment_updateResult>;
    delete(deploymentId: number): Promise<void>;
    getStatus(deploymentId: number): Promise<string>;
}
//# sourceMappingURL=GCPDeploymentService.d.ts.map