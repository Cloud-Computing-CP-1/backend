export interface CreateDeploymentInstanceInput {
    project_id: string | number | (string | number)[] | undefined;
    image_id: string | number;
    cloud_provider: string;
    region: string;
    provider_service?: string | null;
    status: string;
    hostname?: string | null;
    deployment_url?: string | null;
    provider_resource_id?: string | null;
    provider_metadata?: Record<string, any>;
}
export interface DeploymentInstanceRecord {
    id: string;
    project_id: string;
    image_id: string;
    cloud_provider: string;
    region: string;
    provider_service: string | null;
    status: string;
    hostname: string | null;
    deployment_url: string | null;
    provider_resource_id: string | null;
    provider_metadata: Record<string, any>;
    created_at: Date;
    updated_at: Date;
}
export declare const CreateDeploymentInstance: (data: CreateDeploymentInstanceInput) => Promise<string>;
export declare const get_all_deployment_instace: (id: string | string[] | undefined) => Promise<DeploymentInstanceRecord[]>;
export declare const get_all_deployment_instace_AWS: (id: string | string[] | undefined, provider_name: string) => Promise<DeploymentInstanceRecord | undefined>;
export declare const update_Deployment_instance: (id: string | number, taskDefinition: string | undefined, serviceArn: string | undefined, imageId: number | string) => Promise<DeploymentInstanceRecord | undefined>;
//# sourceMappingURL=user.deployment.d.ts.map