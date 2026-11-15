import { type Request, type Response } from "express"
import { ErrorMessage, SucessMessage } from "../utils/Response.js";
import { getCurrentimageRuning_, getProjectEnv, update_url } from "../model/users.projects.js";
import { getAllCloude_Provider } from "../model/admin.provider.js";
import { Clud_Provider_Factory_ } from "../service/Cloud_Provider/factory/CloudProviderFactory.js";
import type { DeploymentInput } from "../service/Cloud_Provider/strategies/CloudProviderStrategy.js";
import { CreateDeploymentInstance, get_all_deployment_instace } from "../model/user.deployment.js";
import { create_deployment_history, get_deployment_history_by_project, get_deployment_history_get_all, Update_deployement_history } from "../model/project.history.js";

export const DeployAppliation = async (req: Request, res: Response) => {
    try {
        const project_id = req.params?.id!;
        const _image_details_ = await getCurrentimageRuning_(project_id)
        const all_env = await getProjectEnv(project_id)
        const imageUri = _image_details_?.image_uri
        const image_id = _image_details_?.id
        const get_All_Provider = await getAllCloude_Provider()
        const deploymentEnv = all_env.map(({ key, value }) => ({
            name: key,
            value: String(value),
        }));
        const first_name = get_All_Provider.find((p) => p.is_enabled == true)
        const providername = first_name.provider_name;

        const contariner_port = 80
        const statergy = Clud_Provider_Factory_.Create(providername)
        const deploymentInput: DeploymentInput = {
            imageUri,
            project_id,
            env: deploymentEnv,
            contariner_port
        };
        const result = await statergy.deploy(deploymentInput)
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

        return SucessMessage(res, 200, "Appliation Deployed Succesfully", result)
    } catch (error) {
        console.error("Deployment failed:", error);
        return ErrorMessage(res, 500, error instanceof Error ? error.message : "Service is Unavailable");
    }
}


export const get_all_deployment_instaces = async (req: Request, res: Response) => {
    try {
        const id = req.params?.id;
        const data = await get_all_deployment_instace(id)
        return SucessMessage(res, 200, "data fetch sucesfully", data)
    } catch (error) {
        return ErrorMessage(res, 503, "Internal server error")
    }
}
export const get_all_deployment_instaces_history_ = async (req: Request, res: Response) => {
    try {
        const data = await get_deployment_history_get_all()
        return SucessMessage(res, 200, "data fetch sucesfully", data)
    } catch (error) {
        console.log(error)
        return ErrorMessage(res, 503, "Internal server error")
    }
}
export const get_all_deployment_instaces_history_project = async (req: Request, res: Response) => {
    try {
        const id = req.params?.id;
        const data = await get_deployment_history_by_project(id)
        return SucessMessage(res, 200, "data fetch sucesfully", data)
    } catch (error) {
        console.log(error)
        return ErrorMessage(res, 503, "Internal server error")
    }
}