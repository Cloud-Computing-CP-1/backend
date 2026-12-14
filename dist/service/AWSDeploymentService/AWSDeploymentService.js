import { ALBService } from "../AWSDeploymentService/ALBService.js";
import { ECSService } from "../AWSDeploymentService/ECSService.js";
import { get__Project_name } from "../../model/users.projects.js";
import { logger } from "../../logger/Migration_logger.js";
export class AWSDeploymentService {
    ecsService = new ECSService();
    albService = new ALBService();
    async deploy(input) {
        logger.info("Starting application deployment.");
        const taskDefinition = await this.ecsService.registerTaskDefinition(input);
        const targetGroup = await this.albService.createTargetGroup(input);
        const project_slug = await get__Project_name(input.project_id);
        const slug = project_slug?.projects_name;
        const { deploymentUrl, ruleArn, hostname } = await this.albService.createListenerRule(input.project_id, slug, targetGroup);
        const { serviceArn, serviceName } = await this.ecsService.createService(input, targetGroup, taskDefinition);
        return {
            status: "RUNNING",
            providerResourceId: serviceArn,
            providerMetadata: {
                taskDefinition,
                targetGroup,
                ruleArn,
                serviceName,
            },
            deploymentUrl,
            hostname,
        };
    }
    async update(input) {
        logger.info("Starting application deployment.");
        const taskDefinition = await this.ecsService.registerTaskDefinition(input);
        const { serviceArn } = await this.ecsService.updateService(input.ServiceName, taskDefinition);
        return { taskDefinition, serviceArn };
    }
}
//# sourceMappingURL=AWSDeploymentService.js.map