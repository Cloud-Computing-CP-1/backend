import { elbv2Client } from "../../AWS/ECSClient.js";
import type { DeploymentInput } from "../Cloud_Provider/strategies/CloudProviderStrategy.js";
import {
    ElasticLoadBalancingV2Client,
    CreateTargetGroupCommand,
    CreateRuleCommand,
    DescribeTargetGroupsCommand,
    DescribeRulesCommand
} from "@aws-sdk/client-elastic-load-balancing-v2";
export class ALBService {

    async createTargetGroup(input: DeploymentInput) {
        const vpcId = process.env.AWS_VPC_ID;

        if (!vpcId) {
            throw new Error("AWS_VPC_ID is not configured");
        }

        const targetGroupName =
            `df-project-${input.project_id}-tg`;

        const command = new CreateTargetGroupCommand({

            Name: targetGroupName,

            Protocol: "HTTP",

            Port: input.contariner_port,

            VpcId: vpcId,

            TargetType: "ip",

            // Health check
            HealthCheckEnabled: true,

            HealthCheckProtocol: "HTTP",

            HealthCheckPath: "/",

            HealthCheckPort: "traffic-port",

            HealthyThresholdCount: 2,

            UnhealthyThresholdCount: 3,

            HealthCheckTimeoutSeconds: 5,

            HealthCheckIntervalSeconds: 30,

            Matcher: {
                HttpCode: "200-399",
            },
        });

        try {
            const response =
                await elbv2Client.send(command);

            const targetGroupArn =
                response.TargetGroups?.[0]?.TargetGroupArn;

            if (!targetGroupArn) {
                throw new Error(
                    "AWS did not return Target Group ARN"
                );
            }

            return targetGroupArn;
        } catch (error: any) {
            if (
                error.name === "DuplicateTargetGroupNameException" ||
                error.name === "TargetGroupAlreadyExistsException" ||
                error.message?.includes("already exists")
            ) {
                console.log(`Target group ${targetGroupName} already exists. Reusing existing ARN...`);
                const describeCmd = new DescribeTargetGroupsCommand({
                    Names: [targetGroupName]
                });
                const describeRes = await elbv2Client.send(describeCmd);
                const existingArn = describeRes.TargetGroups?.[0]?.TargetGroupArn;
                if (existingArn) {
                    return existingArn;
                }
            }
            throw error;
        }
    }



    async createListenerRule(
        projectId: string | string[] | undefined,
        projectSlug: string,
        targetGroupArn: string
    ): Promise<{
        ruleArn: string;
        hostname: string;
        deploymentUrl: string;
    }> {

        const listenerArn = process.env.AWS_ALB_LISTENER_ARN;

        if (!listenerArn) {
            throw new Error(
                "AWS_ALB_LISTENER_ARN is not configured"
            );
        }
        const hostname =
            `${projectSlug}.deployforge.online`;

      
        if (!projectId) {
            throw new Error(
                "project_idrequired"
            );
        }
        const priority = 1000 + Number(projectId);

        const command = new CreateRuleCommand({
            ListenerArn: listenerArn,

            Priority: priority,

            Conditions: [
                {
                    Field: "host-header",

                    HostHeaderConfig: {
                        Values: [hostname],
                    },
                },
            ],

            Actions: [
                {
                    Type: "forward",
                    TargetGroupArn: targetGroupArn,
                },
            ],
        });

        try {
            const response =
                await elbv2Client.send(command);

            const ruleArn =
                response.Rules?.[0]?.RuleArn;

            if (!ruleArn) {
                throw new Error(
                    "AWS did not return Listener Rule ARN"
                );
            }
            const deploymentUrl =
                `https://${hostname}`;
            return {
                ruleArn,
                hostname,
                deploymentUrl,
            };
        } catch (error: any) {
            if (
                error.name === "PriorityInUseException" ||
                error.message?.includes("Priority") ||
                error.message?.includes("already in use")
            ) {
                console.log(`Listener rule priority ${priority} already in use. Checking existing rules...`);
                const describeRulesCmd = new DescribeRulesCommand({
                    ListenerArn: listenerArn
                });
                const rulesRes = await elbv2Client.send(describeRulesCmd);
                const existingRule = rulesRes.Rules?.find(r => r.Priority === String(priority));
                if (existingRule?.RuleArn) {
                    return {
                        ruleArn: existingRule.RuleArn,
                        hostname,
                        deploymentUrl: `https://${hostname}`,
                    };
                }
            }
            throw error;
        }
    }

    async deleteTargetGroup() { }
}