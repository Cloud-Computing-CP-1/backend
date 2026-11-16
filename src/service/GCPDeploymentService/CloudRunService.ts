import { servicesClient } from "./gcpClient.js";

export interface CloudRunDeployResult {
    serviceName: string;
    serviceFullName: string;
    serviceUri?: string;
    latestReadyRevision?: string;
}

export class CloudRunService {
    private getProjectId(): string {
        const projectId = process.env.GCP_PROJECT_ID;
        if (!projectId) {
            throw new Error("GCP_PROJECT_ID is not configured in environment variables");
        }
        return projectId;
    }

    private getRegion(): string {
        return process.env.GCP_REGION || "asia-south1";
    }

    public sanitizeServiceName(id: string | number): string {
        const cleanId = String(id)
            .toLowerCase()
            .replace(/[^a-z0-9-]/g, "-")
            .replace(/-+/g, "-")
            .replace(/^-+|-+$/g, "");
        return `df-project-${cleanId}`;
    }

    public getServicePath(serviceId: string): string {
        const project = this.getProjectId();
        const region = this.getRegion();
        return `projects/${project}/locations/${region}/services/${serviceId}`;
    }

    async getService(serviceId: string) {
        try {
            const name = this.getServicePath(serviceId);
            const [service] = await servicesClient.getService({ name });
            return service;
        } catch (error: any) {
            if (error.code === 5 || error.code === 404 || error.message?.includes("not found")) {
                return null;
            }
            throw error;
        }
    }

    async deployService(
        serviceId: string,
        imageUri: string,
        port: number,
        envVars: { name: string; value: string }[]
    ): Promise<CloudRunDeployResult> {
        const project = this.getProjectId();
        const region = this.getRegion();
        const parent = `projects/${project}/locations/${region}`;
        const name = this.getServicePath(serviceId);

        const cpu = process.env.GCP_RUN_CPU || "1";
        const memory = process.env.GCP_RUN_MEMORY || "512Mi";
        const minInstances = parseInt(process.env.GCP_RUN_MIN_INSTANCES || "0", 10);
        const maxInstances = parseInt(process.env.GCP_RUN_MAX_INSTANCES || "5", 10);
        const ingress = process.env.GCP_RUN_INGRESS || "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER";

        // Google Cloud Run reserves PORT, K_SERVICE, K_REVISION, and K_CONFIGURATION
        // Passing them in template.containers[0].env results in INVALID_ARGUMENT error
        const reservedEnvNames = new Set(["PORT", "K_SERVICE", "K_REVISION", "K_CONFIGURATION"]);

        const portFromEnv = envVars.find(e => e.name?.toUpperCase() === "PORT")?.value;
        const targetPort = port || (portFromEnv ? parseInt(portFromEnv, 10) : undefined) || parseInt(process.env.GCP_CONTAINER_PORT || "80", 10);

        const sanitizedEnv = envVars
            .filter(e => e.name && !reservedEnvNames.has(e.name.toUpperCase()))
            .map(e => ({ name: e.name, value: String(e.value) }));

        const template = {
            containers: [
                {
                    image: imageUri,
                    ports: [
                        {
                            containerPort: targetPort
                        }
                    ],
                    env: sanitizedEnv,
                    resources: {
                        limits: {
                            cpu,
                            memory
                        }
                    }
                }
            ],
            scaling: {
                minInstanceCount: minInstances,
                maxInstanceCount: maxInstances
            }
        };

        const existingService = await this.getService(serviceId);
        let deployedService: any;

        const executeWithImageRetry = async (
            operationType: "create" | "update",
            initialPayload: any,
            retries = 3,
            delayMs = 12000
        ): Promise<any> => {
            let currentOpType = operationType;
            let currentPayload = initialPayload;

            for (let attempt = 1; attempt <= retries + 1; attempt++) {
                try {
                    let op: any;
                    if (currentOpType === "create") {
                        const [createOp] = await servicesClient.createService({
                            parent,
                            serviceId,
                            service: currentPayload
                        });
                        op = createOp;
                    } else {
                        const [updateOp] = await servicesClient.updateService({
                            service: currentPayload
                        });
                        op = updateOp;
                    }

                    const [res] = await op.promise();
                    return res;
                } catch (err: any) {
                    const isImageLookupDelay = err?.message?.includes("mirror.gcr.io") || err?.message?.includes("not found");
                    if (isImageLookupDelay && attempt <= retries) {
                        console.warn(`[CloudRun] Docker Hub image propagation in progress (attempt ${attempt}/${retries + 1}). Waiting ${delayMs / 1000}s for mirror.gcr.io cache sync...`);
                        await new Promise(resolve => setTimeout(resolve, delayMs));

                        // If createService failed on image pull, the service resource already exists in GCP in failed state.
                        // Switch to updateService for subsequent retry attempts to avoid ALREADY_EXISTS error.
                        if (currentOpType === "create") {
                            console.log(`[CloudRun] Switching to updateService for retry attempt ${attempt + 1}...`);
                            currentOpType = "update";
                            currentPayload = {
                                name,
                                template: currentPayload.template,
                                ingress: currentPayload.ingress
                            };
                        }
                    } else {
                        throw err;
                    }
                }
            }
        };

        if (existingService) {
            const isFailedInitial = !existingService.latestReadyRevision &&
                existingService.terminalCondition?.state === "CONDITION_FAILED";

            if (isFailedInitial) {
                console.log(`Cloud Run service ${serviceId} exists but failed initial creation. Recreating service cleanly...`);
                try {
                    const [delOp] = await servicesClient.deleteService({ name });
                    await delOp.promise();
                } catch {
                    // Ignore delete error
                }
                console.log(`Creating new Cloud Run service ${serviceId} in ${region}...`);
                const createPayload = {
                    template,
                    ingress: (ingress as any)
                };
                deployedService = await executeWithImageRetry("create", createPayload);
            } else {
                console.log(`Cloud Run service ${serviceId} already exists. Updating existing service...`);
                const updatePayload = {
                    name,
                    template,
                    ingress: (ingress as any)
                };
                deployedService = await executeWithImageRetry("update", updatePayload);
            }
        } else {
            console.log(`Creating new Cloud Run service ${serviceId} in ${region}...`);
            const createPayload = {
                template,
                ingress: (ingress as any)
            };
            deployedService = await executeWithImageRetry("create", createPayload);
        }

        // Configure Cloud Run invocation permissions for the load balancer architecture
        try {
            console.log(`Configuring invoker permissions for ${serviceId}...`);
            await servicesClient.setIamPolicy({
                resource: name,
                policy: {
                    bindings: [
                        {
                            role: "roles/run.invoker",
                            members: ["allUsers"]
                        }
                    ]
                }
            });
        } catch (iamError: any) {
            console.warn(`Warning: Could not set allUsers invoker IAM policy on ${serviceId}:`, iamError.message);
        }

        return {
            serviceName: serviceId,
            serviceFullName: deployedService.name || name,
            serviceUri: deployedService.uri,
            latestReadyRevision: deployedService.latestReadyRevision || deployedService.latestCreatedRevision
        };
    }

    async updateService(
        serviceId: string,
        imageUri: string,
        port: number,
        envVars: { name: string; value: string }[]
    ): Promise<CloudRunDeployResult> {
        return this.deployService(serviceId, imageUri, port, envVars);
    }

    async deleteService(serviceId: string): Promise<void> {
        try {
            const name = this.getServicePath(serviceId);
            const existing = await this.getService(serviceId);
            if (!existing) {
                console.log(`Cloud Run service ${serviceId} does not exist. Skipping deletion.`);
                return;
            }
            console.log(`Deleting Cloud Run service ${serviceId}...`);
            const [operation] = await servicesClient.deleteService({ name });
            await operation.promise();
            console.log(`Cloud Run service ${serviceId} deleted.`);
        } catch (error: any) {
            if (error.code === 5 || error.code === 404 || error.message?.includes("not found")) {
                return;
            }
            throw error;
        }
    }

    async getStatus(serviceId: string): Promise<string> {
        try {
            const service = await this.getService(serviceId);
            if (!service) {
                return "STOPPED";
            }
            if (service.reconciling) {
                return "DEPLOYING";
            }
            const readyCondition = service.conditions?.find(c => c.type === "Ready");
            if (readyCondition) {
                if (readyCondition.state === "CONDITION_SUCCEEDED") return "RUNNING";
                if (readyCondition.state === "CONDITION_FAILED") return "FAILED";
                if (readyCondition.state === "CONDITION_PENDING") return "DEPLOYING";
            }
            return "RUNNING";
        } catch (error) {
            console.warn(`Error getting status for Cloud Run service ${serviceId}:`, error);
            return "FAILED";
        }
    }
}
