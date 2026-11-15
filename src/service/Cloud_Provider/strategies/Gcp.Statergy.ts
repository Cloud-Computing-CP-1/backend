import type {
    CloudProviderStrategy,
    Deployment_update_Input,
    Deployment_updateResult,
    DeploymentInput,
    DeploymentResult
} from "./CloudProviderStrategy.js";
import { GCPDeploymentService } from "../../GCPDeploymentService/GCPDeploymentService.js";

export class GCPDeploymentStrategy implements CloudProviderStrategy {
    private gcpDeployment: GCPDeploymentService;

    constructor(gcpDeploymentService?: GCPDeploymentService) {
        this.gcpDeployment = gcpDeploymentService || new GCPDeploymentService();
    }

    async deploy(input: DeploymentInput): Promise<DeploymentResult> {
        return await this.gcpDeployment.deploy(input);
    }

    async update(input: Deployment_update_Input): Promise<Deployment_updateResult> {
        return await this.gcpDeployment.update(input);
    }

    async delete(id: number): Promise<void> {
        return await this.gcpDeployment.delete(id);
    }

    async getStatus(id: number): Promise<string> {
        return await this.gcpDeployment.getStatus(id);
    }
}   