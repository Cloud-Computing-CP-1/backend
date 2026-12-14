import type {
    DeploymentInput,
    Deployment_update_Input,
    DeploymentResult,
    Deployment_updateResult
} from "../Cloud_Provider/strategies/CloudProviderStrategy.js";
import { CloudRunService } from "./CloudRunService.js";
import { GCPComputeService } from "./GCPComputeService.js";
import { DockerHubSyncService } from "./DockerHubSyncService.js";
import { validateGcpCredentials } from "./gcpClient.js";
import { get__Project_name } from "../../model/users.projects.js";
import { logger } from "../../logger/Migration_logger.js";

export class GCPDeploymentService {
    private cloudRunService = new CloudRunService();
    private computeService = new GCPComputeService();
    private dockerHubSyncService = new DockerHubSyncService();

    private extractCleanId(projectIdInput: string | string[] | undefined): string {
        const rawId = Array.isArray(projectIdInput) ? projectIdInput[0] : projectIdInput;
        if (!rawId) {
            throw new Error("project_id is required for GCP deployment");
        }
        return String(rawId)
            .toLowerCase()
            .replace(/[^a-z0-9-]/g, "-")
            .replace(/-+/g, "-")
            .replace(/^-+|-+$/g, "");
    }

    private async resolveHostname(projectIdInput: string | string[] | undefined, cleanId: string): Promise<string> {
        const domain = process.env.GCP_DOMAIN || "deployforge.online";
        let slug = `project-${cleanId}`;

        try {
            const projectSlug = await get__Project_name(projectIdInput);
            if (projectSlug?.projects_name) {
                const sanitized = projectSlug.projects_name
                    .toLowerCase()
                    .replace(/[^a-z0-9-]/g, "-")
                    .replace(/-+/g, "-")
                    .replace(/^-+|-+$/g, "");
                if (sanitized) {
                    slug = sanitized;
                }
            }
        } catch {
            // Fallback to project-{cleanId}
        }

        return `${slug}.${domain}`;
    }

    public resolveDockerHubImageUri(rawImageUri: string): string {
        if (!rawImageUri) {
            throw new Error("imageUri is required for GCP Cloud Run deployment");
        }

        // 1. If explicit full image override is provided in environment variables, use it
        if (process.env.GCP_IMAGE_URI || process.env.DOCKER_HUB_IMAGE) {
            const explicit = process.env.GCP_IMAGE_URI || process.env.DOCKER_HUB_IMAGE!;
            console.log(`[GCP Image Handling] Using explicit Docker Hub image from env: "${explicit}"`);
            return explicit;
        }

        // 2. If it's already a Docker Hub URI or custom non-ECR image
        const isEcr = rawImageUri.includes("ecr.aws") || rawImageUri.includes("amazonaws.com");
        if (!isEcr) {
            return rawImageUri;
        }

        // 3. Convert AWS ECR URI to Docker Hub URI
        // E.g.: public.ecr.aws/z9z2q0b8/imageforge/apps:person_project-main-1794737776
        const parts = rawImageUri.split("/");
        const lastPart = parts[parts.length - 1] || "app:latest";
        const [repoOrApp, rawTag] = lastPart.includes(":") ? lastPart.split(":") : [lastPart, "latest"];
        const tag = process.env.DOCKER_HUB_TAG || rawTag;

        const dockerUser = process.env.DOCKER_HUB_USERNAME || process.env.DOCKER_USERNAME || "20051404";
        const dockerRepo = process.env.DOCKER_HUB_REPOSITORY || `${dockerUser}/${repoOrApp}`;

        const baseRepo = dockerRepo.includes("/") ? dockerRepo : `${dockerUser}/${dockerRepo}`;
        // Using index.docker.io avoids Cloud Run's mirror.gcr.io stale negative cache
        const dockerHubUri = `index.docker.io/${baseRepo}:${tag}`;

        console.log(`[GCP Image Handling] Mapped AWS ECR URI "${rawImageUri}" -> Docker Hub URI "${dockerHubUri}"`);
        return dockerHubUri;
    }

    async deploy(input: DeploymentInput): Promise<DeploymentResult> {
        const credCheck = validateGcpCredentials();
        if (!credCheck.valid) {
            throw new Error(credCheck.message);
        }

        const cleanId = this.extractCleanId(input.project_id);
        const region = process.env.GCP_REGION || "asia-south1";
        const urlMapName = process.env.GCP_URL_MAP_NAME || "deployforge-url-map";

        // Deterministic resource naming
        const cloudRunServiceName = `df-project-${cleanId}`;
        const negName = `df-project-${cleanId}-neg`;
        const backendServiceName = `df-project-${cleanId}-backend`;
        const hostname = await this.resolveHostname(input.project_id, cleanId);

        // Retrieve Docker Hub image URI for GCP Cloud Run
        const gcpImageUri = this.resolveDockerHubImageUri(input.imageUri);

        // Auto-sync image to Docker Hub if missing (Cloud Run cannot pull from AWS ECR)
        await this.dockerHubSyncService.ensureImageOnDockerHub(input.imageUri, gcpImageUri);

        console.log(`[GCP] Starting deployment for project ID: ${cleanId}`);
        console.log(`[GCP] Cloud Run service: ${cloudRunServiceName}`);
        console.log(`[GCP] Cloud Run Image: ${gcpImageUri}`);
        console.log(`[GCP] Serverless NEG: ${negName}`);
        console.log(`[GCP] Backend Service: ${backendServiceName}`);
        console.log(`[GCP] Hostname: ${hostname}`);

        // 1. Deploy / update Cloud Run service with container specs and env vars
        const cloudRunResult = await this.cloudRunService.deployService(
            cloudRunServiceName,
            gcpImageUri,
            input.contariner_port,
            input.env || []
        );

        // 2. Create regional Serverless NEG pointing to Cloud Run service
        const negResourceUri = await this.computeService.ensureServerlessNeg(
            negName,
            cloudRunServiceName
        );

        // 3. Create global Backend Service and attach Serverless NEG
        await this.computeService.ensureBackendService(
            backendServiceName,
            negResourceUri
        );

        // 4. Update URL Map to route hostname to the Backend Service
        await this.computeService.addHostRuleToUrlMap(
            hostname,
            backendServiceName,
            cleanId
        );

        const deploymentUrl = `https://${hostname}`;
        console.log(`[GCP] Deployment successful! Serving at: ${deploymentUrl}`);

        return {
            status: "RUNNING" as const,
            deploymentUrl,
            hostname,
            providerResourceId: cloudRunResult.serviceFullName,
            providerMetadata: {
                cloudRunService: cloudRunServiceName,
                serviceName: cloudRunServiceName,
                region,
                imageUri: gcpImageUri,
                serverlessNeg: negName,
                backendService: backendServiceName,
                urlMap: urlMapName,
                hostname,
                provider: "GCP"
            }
        };
    }

    async update(input: Deployment_update_Input): Promise<Deployment_updateResult> {
        logger.info("Starting application deployment.");
        const credCheck = validateGcpCredentials();
        if (!credCheck.valid) {
            throw new Error(credCheck.message);
        }

        const cleanId = this.extractCleanId(input.project_id);
        const serviceName = input.ServiceName || `df-project-${cleanId}`;

        // Retrieve Docker Hub image URI for GCP Cloud Run
        const gcpImageUri = this.resolveDockerHubImageUri(input.imageUri);

        // Auto-sync image to Docker Hub if missing (Cloud Run cannot pull from AWS ECR)
        await this.dockerHubSyncService.ensureImageOnDockerHub(input.imageUri, gcpImageUri);

        console.log(`[GCP] Updating Cloud Run service ${serviceName} with Docker Hub image ${gcpImageUri}...`);
        const result = await this.cloudRunService.updateService(
            serviceName,
            gcpImageUri,
            input.contariner_port,
            input.env || []
        );

        return {
            serviceArn: result.serviceFullName,
            taskDefinition: result.latestReadyRevision || result.serviceFullName
        };
    }

    async delete(deploymentId: number): Promise<void> {
        const cleanId = String(deploymentId).toLowerCase().replace(/[^a-z0-9-]/g, "-");
        const domain = process.env.GCP_DOMAIN || "deployforge.online";
        const hostname = `project-${cleanId}.${domain}`;
        const cloudRunServiceName = `df-project-${cleanId}`;
        const negName = `df-project-${cleanId}-neg`;
        const backendServiceName = `df-project-${cleanId}-backend`;

        console.log(`[GCP] Deleting resources for project ${deploymentId}...`);

        // 1. Remove host rule from URL Map
        try {
            await this.computeService.removeHostRuleFromUrlMap(hostname, cleanId);
        } catch (error: any) {
            console.warn(`[GCP] Could not remove URL Map host rule for ${hostname}:`, error.message);
        }

        // 2. Delete Backend Service
        try {
            await this.computeService.deleteBackendService(backendServiceName);
        } catch (error: any) {
            console.warn(`[GCP] Could not delete Backend Service ${backendServiceName}:`, error.message);
        }

        // 3. Delete Serverless NEG
        try {
            await this.computeService.deleteServerlessNeg(negName);
        } catch (error: any) {
            console.warn(`[GCP] Could not delete Serverless NEG ${negName}:`, error.message);
        }

        // 4. Delete Cloud Run Service
        try {
            await this.cloudRunService.deleteService(cloudRunServiceName);
        } catch (error: any) {
            console.warn(`[GCP] Could not delete Cloud Run service ${cloudRunServiceName}:`, error.message);
        }

        console.log(`[GCP] Deletion complete for project ${deploymentId}.`);
    }

    async getStatus(deploymentId: number): Promise<string> {
        const cleanId = String(deploymentId).toLowerCase().replace(/[^a-z0-9-]/g, "-");
        const cloudRunServiceName = `df-project-${cleanId}`;
        return this.cloudRunService.getStatus(cloudRunServiceName);
    }
}
