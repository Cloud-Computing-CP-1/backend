import {
    regionNegClient,
    backendServicesClient,
    urlMapsClient,
    regionOpsClient,
    globalOpsClient
} from "./gcpClient.js";

export class GCPComputeService {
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

    private getUrlMapName(): string {
        const urlMap = process.env.GCP_URL_MAP_NAME;
        if (!urlMap) {
            throw new Error("GCP_URL_MAP_NAME is not configured in environment variables");
        }
        return urlMap;
    }

    // --- REGIONAL SERVERLESS NEG ---

    async getServerlessNeg(negName: string) {
        try {
            const project = this.getProjectId();
            const region = this.getRegion();
            const [neg] = await regionNegClient.get({
                project,
                region,
                networkEndpointGroup: negName
            });
            return neg;
        } catch (error: any) {
            if (error.code === 5 || error.code === 404 || error.message?.includes("not found")) {
                return null;
            }
            throw error;
        }
    }

    async ensureServerlessNeg(negName: string, cloudRunServiceName: string): Promise<string> {
        const project = this.getProjectId();
        const region = this.getRegion();
        const existing = await this.getServerlessNeg(negName);

        if (existing) {
            console.log(`Serverless NEG ${negName} already exists. Reusing...`);
            return existing.selfLink || `projects/${project}/regions/${region}/networkEndpointGroups/${negName}`;
        }

        console.log(`Creating Serverless NEG ${negName} pointing to Cloud Run service ${cloudRunServiceName}...`);
        const [operation] = await regionNegClient.insert({
            project,
            region,
            networkEndpointGroupResource: {
                name: negName,
                networkEndpointType: "SERVERLESS",
                cloudRun: {
                    service: cloudRunServiceName
                }
            }
        });

        if (operation.name) {
            console.log(`Waiting for regional NEG creation operation ${operation.name}...`);
            await regionOpsClient.wait({
                project,
                region,
                operation: operation.name
            });
        }

        return `projects/${project}/regions/${region}/networkEndpointGroups/${negName}`;
    }

    async deleteServerlessNeg(negName: string): Promise<void> {
        try {
            const project = this.getProjectId();
            const region = this.getRegion();
            const existing = await this.getServerlessNeg(negName);
            if (!existing) {
                console.log(`Serverless NEG ${negName} not found. Skipping deletion.`);
                return;
            }

            console.log(`Deleting Serverless NEG ${negName}...`);
            const [operation] = await regionNegClient.delete({
                project,
                region,
                networkEndpointGroup: negName
            });

            if (operation.name) {
                await regionOpsClient.wait({
                    project,
                    region,
                    operation: operation.name
                });
            }
            console.log(`Serverless NEG ${negName} deleted.`);
        } catch (error: any) {
            if (error.code === 5 || error.code === 404 || error.message?.includes("not found")) {
                return;
            }
            throw error;
        }
    }

    // --- GLOBAL BACKEND SERVICE ---

    async getBackendService(backendServiceName: string) {
        try {
            const project = this.getProjectId();
            const [backend] = await backendServicesClient.get({
                project,
                backendService: backendServiceName
            });
            return backend;
        } catch (error: any) {
            if (error.code === 5 || error.code === 404 || error.message?.includes("not found")) {
                return null;
            }
            throw error;
        }
    }

    async ensureBackendService(backendServiceName: string, negResourceUri: string): Promise<string> {
        const project = this.getProjectId();
        const existing = await this.getBackendService(backendServiceName);
        const lbScheme = process.env.GCP_LOAD_BALANCING_SCHEME || "EXTERNAL_MANAGED";

        if (existing) {
            console.log(`Backend Service ${backendServiceName} already exists.`);
            // Verify backend group is attached
            const hasNeg = existing.backends?.some(b => b.group?.includes(negResourceUri));
            if (!hasNeg) {
                console.log(`Attaching NEG ${negResourceUri} to existing Backend Service ${backendServiceName}...`);
                const updatedBackends = [...(existing.backends || []), { group: negResourceUri }];
                const [op] = await backendServicesClient.patch({
                    project,
                    backendService: backendServiceName,
                    backendServiceResource: {
                        backends: updatedBackends
                    }
                });
                if (op.name) {
                    await globalOpsClient.wait({ project, operation: op.name });
                }
            }
            return existing.selfLink || `projects/${project}/global/backendServices/${backendServiceName}`;
        }

        console.log(`Creating global Backend Service ${backendServiceName} with NEG ${negResourceUri}...`);
        const [operation] = await backendServicesClient.insert({
            project,
            backendServiceResource: {
                name: backendServiceName,
                loadBalancingScheme: lbScheme as any,
                protocol: "HTTPS",
                backends: [
                    {
                        group: negResourceUri
                    }
                ]
            }
        });

        if (operation.name) {
            console.log(`Waiting for Backend Service creation operation ${operation.name}...`);
            await globalOpsClient.wait({
                project,
                operation: operation.name
            });
        }

        return `projects/${project}/global/backendServices/${backendServiceName}`;
    }

    async deleteBackendService(backendServiceName: string): Promise<void> {
        try {
            const project = this.getProjectId();
            const existing = await this.getBackendService(backendServiceName);
            if (!existing) {
                console.log(`Backend Service ${backendServiceName} not found. Skipping deletion.`);
                return;
            }

            console.log(`Deleting global Backend Service ${backendServiceName}...`);
            const [operation] = await backendServicesClient.delete({
                project,
                backendService: backendServiceName
            });

            if (operation.name) {
                await globalOpsClient.wait({
                    project,
                    operation: operation.name
                });
            }
            console.log(`Backend Service ${backendServiceName} deleted.`);
        } catch (error: any) {
            if (error.code === 5 || error.code === 404 || error.message?.includes("not found")) {
                return;
            }
            throw error;
        }
    }

    // --- URL MAP HOSTNAME ROUTING RULE ---

    async getUrlMap() {
        const project = this.getProjectId();
        const urlMapName = this.getUrlMapName();
        const [urlMap] = await urlMapsClient.get({
            project,
            urlMap: urlMapName
        });
        return urlMap;
    }

    async addHostRuleToUrlMap(
        hostname: string,
        backendServiceName: string,
        cleanId: string
    ): Promise<string> {
        const project = this.getProjectId();
        const urlMapName = this.getUrlMapName();
        const urlMap = await this.getUrlMap();

        const pathMatcherName = `pm-${cleanId}`;
        const backendServiceUri = `projects/${project}/global/backendServices/${backendServiceName}`;

        urlMap.hostRules = urlMap.hostRules || [];
        urlMap.pathMatchers = urlMap.pathMatchers || [];

        // Preserve all existing host rules and path matchers for other projects!
        // Remove any prior entry matching this specific hostname or pathMatcher
        urlMap.hostRules = urlMap.hostRules.filter(
            hr => !hr.hosts?.includes(hostname) && hr.pathMatcher !== pathMatcherName
        );
        urlMap.pathMatchers = urlMap.pathMatchers.filter(
            pm => pm.name !== pathMatcherName
        );

        // Add new path matcher and host rule for this project
        urlMap.pathMatchers.push({
            name: pathMatcherName,
            defaultService: backendServiceUri
        });

        urlMap.hostRules.push({
            hosts: [hostname],
            pathMatcher: pathMatcherName
        });

        console.log(`Updating URL Map ${urlMapName} with host rule for ${hostname} -> ${pathMatcherName}...`);
        const [operation] = await urlMapsClient.update({
            project,
            urlMap: urlMapName,
            urlMapResource: urlMap
        });

        if (operation.name) {
            console.log(`Waiting for URL Map update operation ${operation.name}...`);
            await globalOpsClient.wait({
                project,
                operation: operation.name
            });
        }

        console.log(`URL Map ${urlMapName} updated successfully for ${hostname}.`);
        return urlMapName;
    }

    async removeHostRuleFromUrlMap(hostname: string, cleanId: string): Promise<void> {
        try {
            const project = this.getProjectId();
            const urlMapName = this.getUrlMapName();
            const urlMap = await this.getUrlMap();

            const pathMatcherName = `pm-${cleanId}`;

            const originalHostRuleCount = (urlMap.hostRules || []).length;
            urlMap.hostRules = (urlMap.hostRules || []).filter(
                hr => !hr.hosts?.includes(hostname) && hr.pathMatcher !== pathMatcherName
            );
            urlMap.pathMatchers = (urlMap.pathMatchers || []).filter(
                pm => pm.name !== pathMatcherName
            );

            if ((urlMap.hostRules || []).length === originalHostRuleCount) {
                console.log(`Host rule for ${hostname} not found in URL Map. Skipping update.`);
                return;
            }

            console.log(`Removing host rule for ${hostname} from URL Map ${urlMapName}...`);
            const [operation] = await urlMapsClient.update({
                project,
                urlMap: urlMapName,
                urlMapResource: urlMap
            });

            if (operation.name) {
                await globalOpsClient.wait({
                    project,
                    operation: operation.name
                });
            }
            console.log(`Removed host rule for ${hostname} from URL Map ${urlMapName}.`);
        } catch (error: any) {
            console.warn(`Warning: Could not remove host rule from URL Map:`, error.message);
        }
    }
}
