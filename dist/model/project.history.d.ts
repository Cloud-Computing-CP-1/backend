export interface DeploymentHistoryRecord {
    id: string;
    deployment_instance_id: string;
    project_id: string;
    image_id: string;
    cloud_provider_name: string;
    status: string;
    task_definition?: string | null;
}
export declare const create_deployment_history: (deployment_instance_id: string | number, project_id: string | number | (string | number)[], image_id: string | number, cloud_provider_name: string, task_definition: string) => Promise<DeploymentHistoryRecord>;
export declare const get_deployment_history_get_all: () => Promise<any[]>;
export declare const get_deployment_history_by_project: (projectId: string | number | (string | number)[] | undefined) => Promise<any[]>;
export declare const Update_deployement_history: (idOrDeploymentInstanceId: string | number, taskDefinition: string) => Promise<DeploymentHistoryRecord | undefined>;
//# sourceMappingURL=project.history.d.ts.map