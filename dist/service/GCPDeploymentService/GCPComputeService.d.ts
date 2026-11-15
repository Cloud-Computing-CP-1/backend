export declare class GCPComputeService {
    private getProjectId;
    private getRegion;
    private getUrlMapName;
    getServerlessNeg(negName: string): Promise<import("@google-cloud/compute/build/protos/protos.js").google.cloud.compute.v1.INetworkEndpointGroup | null>;
    ensureServerlessNeg(negName: string, cloudRunServiceName: string): Promise<string>;
    deleteServerlessNeg(negName: string): Promise<void>;
    getBackendService(backendServiceName: string): Promise<import("@google-cloud/compute/build/protos/protos.js").google.cloud.compute.v1.IBackendService | null>;
    ensureBackendService(backendServiceName: string, negResourceUri: string): Promise<string>;
    deleteBackendService(backendServiceName: string): Promise<void>;
    getUrlMap(): Promise<import("@google-cloud/compute/build/protos/protos.js").google.cloud.compute.v1.IUrlMap>;
    addHostRuleToUrlMap(hostname: string, backendServiceName: string, cleanId: string): Promise<string>;
    removeHostRuleFromUrlMap(hostname: string, cleanId: string): Promise<void>;
}
//# sourceMappingURL=GCPComputeService.d.ts.map