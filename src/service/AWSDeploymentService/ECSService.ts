import { RegisterTaskDefinitionCommand, type RegisterTaskDefinitionCommandOutput, CreateServiceCommand, UpdateClusterCommand, UpdateServiceCommand, DescribeServicesCommand } from "@aws-sdk/client-ecs";
import type { DeploymentInput } from "../Cloud_Provider/strategies/CloudProviderStrategy.js";
import { ecsClient } from "../../AWS/ECSClient.js";

export class ECSService {

    async registerTaskDefinition(input: DeploymentInput) {
        const containerName =
            `df-project-${input.project_id}`;

        const family =
            `df-project-${input.project_id}`;
        const cammand = new RegisterTaskDefinitionCommand({
            family,
            networkMode: "awsvpc",
            requiresCompatibilities: [
                "FARGATE"
            ],
            cpu: "256",
            memory: "512",
            executionRoleArn:
                process.env.ECS_EXECUTION_ROLE_ARN,
            containerDefinitions: [
                {

                    name: containerName,
                    image: input.imageUri,
                    portMappings: [
                        {
                            containerPort: input.contariner_port,
                            protocol: "tcp"
                        }
                    ],
                    environment: input.env
                }
            ]
        })
        const response: RegisterTaskDefinitionCommandOutput = await ecsClient.send(cammand)
        const taskDefinitionArn =
            response.taskDefinition
                ?.taskDefinitionArn;

        if (!taskDefinitionArn) {
            throw new Error(
                "AWS did not return task definition ARN"
            );
        }
        return taskDefinitionArn
    }

    async getService(serviceName: string, cluster: string = process.env.AWS_ECS_CLUSTER || "deployforge-cluster") {
        try {
            const command = new DescribeServicesCommand({
                cluster,
                services: [serviceName]
            });
            const response = await ecsClient.send(command);
            const service = response.services?.find(
                s => s.serviceName === serviceName && s.status !== "INACTIVE"
            );
            return service || null;
        } catch (error) {
            console.warn(`Error checking existing ECS service ${serviceName}:`, error);
            return null;
        }
    }

    async createService(input: DeploymentInput, TargetGroupArn: string, taskDefinitionArn: string): Promise<{ serviceArn: string, serviceName: string }> {
        const cluster = process.env.AWS_ECS_CLUSTER || "deployforge-cluster";
        const serviceName =
            `df-project-${input.project_id}-service`;

        // Check whether service already exists before creating to prevent duplicate ECS services on retries
        const existingService = await this.getService(serviceName, cluster);
        if (existingService && existingService.serviceArn) {
            console.log(`ECS Service ${serviceName} already exists (${existingService.status}). Reusing and updating existing service...`);
            const { serviceArn } = await this.updateService(serviceName, taskDefinitionArn);
            return { serviceArn: serviceArn || existingService.serviceArn, serviceName };
        }

        const subnetIds = process.env.AWS_SUBNET_ID
            ?.split(",")
            .map(id => id.trim());

        const securityGroupId =
            process.env.AWS_FARGATE_SECURITY_GROUP_ID;

        if (!subnetIds || subnetIds.length < 2) {
            throw new Error("At least 2 subnet IDs are required");
        }

        if (!securityGroupId) {
            throw new Error("Fargate Security Group ID missing");
        }

        const containerName =
            `df-project-${input.project_id}`;

        const command = new CreateServiceCommand({

            cluster,

            serviceName,

            taskDefinition: taskDefinitionArn,

            desiredCount: 1,

            launchType: "FARGATE",

            networkConfiguration: {
                awsvpcConfiguration: {
                    subnets: subnetIds,
                    securityGroups: [securityGroupId],

                    // For first deployment/testing
                    assignPublicIp: "ENABLED"
                }
            },

            loadBalancers: [
                {
                    targetGroupArn: TargetGroupArn,
                    containerPort: input.contariner_port,
                    containerName,
                }
            ]
        });

        try {
            const response = await ecsClient.send(command);

            const serviceArn = response.service?.serviceArn;

            if (!serviceArn) {
                throw new Error("ECS Service ARN not returned");
            }

            console.log("ECS Service created:", serviceArn);

            return { serviceArn, serviceName };
        } catch (error: any) {
            // If the service already exists due to race condition or retry, update existing
            if (
                error.name === "InvalidParameterException" &&
                (error.message?.includes("Creation of service was not idempotent") || error.message?.includes("already exists"))
            ) {
                console.log(`ECS Service ${serviceName} already existed during creation. Reusing and updating...`);
                const { serviceArn } = await this.updateService(serviceName, taskDefinitionArn);
                return { serviceArn, serviceName };
            }
            throw error;
        }
    }

    async updateService(serviceName: string, taskDefinitionArn: string): Promise<{ serviceArn: string }> {
        const cluster = process.env.AWS_ECS_CLUSTER || "deployforge-cluster";
        const command = new UpdateServiceCommand({
            cluster,
            service: serviceName,
            taskDefinition: taskDefinitionArn,
            forceNewDeployment: true
        });
        const response = await ecsClient.send(command);
        const serviceArn = response.service?.serviceArn;
        console.log("Updated ECS service ARN:", serviceArn);
        if (!serviceArn) {
            throw new Error("ECS Service ARN not returned on update");
        }
        return { serviceArn };
    }
    async waitUntilHealthy() {
        // ECS checking
    }
}