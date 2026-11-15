import { GCPDeploymentService } from "../../GCPDeploymentService/GCPDeploymentService.js";
export class GCPDeploymentStrategy {
    gcpDeployment;
    constructor(gcpDeploymentService) {
        this.gcpDeployment = gcpDeploymentService || new GCPDeploymentService();
    }
    async deploy(input) {
        return await this.gcpDeployment.deploy(input);
    }
    async update(input) {
        return await this.gcpDeployment.update(input);
    }
    async delete(id) {
        return await this.gcpDeployment.delete(id);
    }
    async getStatus(id) {
        return await this.gcpDeployment.getStatus(id);
    }
}
//# sourceMappingURL=Gcp.Statergy.js.map