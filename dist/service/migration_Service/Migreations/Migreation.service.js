import { get_all_deployment_instaces_history_ } from "../../../controller/Deployemnt.controller.js";
import { logger } from "../../../logger/Migration_logger.js";
import { create_deployment_history, get_deployment_history_by_project, Update_deployement_history } from "../../../model/project.history.js";
import { get_all_deployment_instace_AWS, update_Deployment_instance } from "../../../model/user.deployment.js";
import { getCurrentimageRuning_, getProjectEnv, update_project_details, update_status, update_url } from "../../../model/users.projects.js";
import { Clud_Provider_Factory_ } from "../../Cloud_Provider/factory/CloudProviderFactory.js";
import { HealthCheckFactory } from "../HeathCheck/HealthCheckFactory.js";
import { Provider_Name } from "../HeathCheck/HealthCheckFactory.js";
export class Migration_Service {
    static async migrate(project_id, provider_name) {
        console.log(project_id, provider_name);
        const _image_details_ = await getCurrentimageRuning_(project_id);
        const all_env = await getProjectEnv(project_id);
        const imageUri = _image_details_?.image_uri;
        const image_id = _image_details_?.id;
        const deploymentEnv = all_env.map(({ key, value }) => ({
            name: key,
            value: String(value),
        }));
        const contariner_port = 80;
        await update_status(Number(project_id), "DEPLOYING");
        logger.info("Initiating cloud deployment process...");
        // const statergy = Clud_Provider_Factory_.Create(provider_name)
        const existingDeployment = await get_all_deployment_instace_AWS(project_id, provider_name);
        if (!existingDeployment) {
            logger.info("Deployment request received. Processing...");
            const deploymentInput = {
                imageUri,
                project_id,
                env: deploymentEnv,
                contariner_port
            };
            // Create new Dployment
        }
        else {
            logger.info("Deployment request received. Processing...");
            const metadata = existingDeployment.provider_metadata;
            const serviceName = metadata.serviceName;
            const deploymentInput_update = {
                project_id: project_id,
                imageUri: imageUri,
                env: deploymentEnv,
                contariner_port: 80,
                ServiceName: serviceName
            };
            await create_deployment_history(existingDeployment.id, project_id, image_id, provider_name, "");
            const statergy = Clud_Provider_Factory_.Create(provider_name);
            const { taskDefinition, serviceArn } = await statergy.update(deploymentInput_update);
            await update_Deployment_instance(existingDeployment.id, taskDefinition, serviceArn, image_id);
            await update_status(Number(project_id), "RUNNING");
            logger.info("Deployment completed successfully.");
            await Update_deployement_history(existingDeployment.id, taskDefinition);
            await update_project_details(project_id, "RUNNING", provider_name);
            logger.info("Project is running successfully on the selected cloud provider.");
            logger.info("Application is now live and accessible.");
        }
        return {
            success: true,
            project_id,
            image_id
        };
    }
}
//# sourceMappingURL=Migreation.service.js.map