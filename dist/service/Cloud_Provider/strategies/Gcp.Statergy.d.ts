import type { CloudProviderStrategy, Deployment_update_Input, Deployment_updateResult, DeploymentInput, DeploymentResult } from "./CloudProviderStrategy.js";
import { GCPDeploymentService } from "../../GCPDeploymentService/GCPDeploymentService.js";
export declare class GCPDeploymentStrategy implements CloudProviderStrategy {
    private gcpDeployment;
    constructor(gcpDeploymentService?: GCPDeploymentService);
    deploy(input: DeploymentInput): Promise<DeploymentResult>;
    update(input: Deployment_update_Input): Promise<Deployment_updateResult>;
    delete(id: number): Promise<void>;
    getStatus(id: number): Promise<string>;
}
//# sourceMappingURL=Gcp.Statergy.d.ts.map