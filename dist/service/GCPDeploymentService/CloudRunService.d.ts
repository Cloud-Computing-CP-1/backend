export interface CloudRunDeployResult {
    serviceName: string;
    serviceFullName: string;
    serviceUri?: string;
    latestReadyRevision?: string;
}
export declare class CloudRunService {
    private getProjectId;
    private getRegion;
    sanitizeServiceName(id: string | number): string;
    getServicePath(serviceId: string): string;
    getService(serviceId: string): Promise<import("@google-cloud/run/build/protos/protos.js").google.cloud.run.v2.IService | null>;
    deployService(serviceId: string, imageUri: string, port: number, envVars: {
        name: string;
        value: string;
    }[]): Promise<CloudRunDeployResult>;
    updateService(serviceId: string, imageUri: string, port: number, envVars: {
        name: string;
        value: string;
    }[]): Promise<CloudRunDeployResult>;
    deleteService(serviceId: string): Promise<void>;
    getStatus(serviceId: string): Promise<string>;
}
//# sourceMappingURL=CloudRunService.d.ts.map