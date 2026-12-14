import { create_deployment_history, Update_deployement_history } from "../model/project.history.js";
import { CreateDeploymentInstance } from "../model/user.deployment.js";
import { update_url } from "../model/users.projects.js";
import type { DeploymentInput, DeploymentResult } from "../service/Cloud_Provider/strategies/CloudProviderStrategy.js";

export const Update_Deployment_details_ = async (result: DeploymentResult, providername: string, deploymentInput: DeploymentInput, image_id: string, project_id: string | string[]) => {
    try {
        const {
            status,
            deploymentUrl,
            hostname,
            providerResourceId,
            providerMetadata
        } = result;

        const isGcp = providername.toUpperCase() === "GCP";
        const region = isGcp
            ? (process.env.GCP_REGION || "asia-south1")
            : process.env.AWS_REGION!;
        const provider_service = isGcp ? "CLOUD_RUN" : "ECS_FARGATE";

        const deploymentData = {
            project_id: deploymentInput.project_id,
            image_id: image_id,
            cloud_provider: providername,
            region,
            provider_service,
            status,
            hostname: hostname ?? null,
            deployment_url: deploymentUrl ?? null,
            provider_resource_id: providerResourceId ?? null,
            provider_metadata: providerMetadata ?? {}
        };

        const deployment_instance_id: string = await CreateDeploymentInstance(deploymentData);

        const resourceIdentifier = isGcp
            ? (providerMetadata?.cloudRunService || providerResourceId || "CLOUD_RUN")
            : (providerMetadata?.taskDefinition || "");

        await create_deployment_history(
            deployment_instance_id,
            project_id,
            image_id,
            providername,
            resourceIdentifier
        );

        await Update_deployement_history(
            deployment_instance_id,
            resourceIdentifier
        );

        await update_url(project_id, deploymentUrl, "RUNNING", providername);
    } catch (error) {
        throw new Error("Helper function fail deu to internal server Error")
    }
}