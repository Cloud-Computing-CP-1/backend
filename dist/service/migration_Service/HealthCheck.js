import { ECSClient, DescribeClustersCommand, } from "@aws-sdk/client-ecs";
const ecs = new ECSClient({
    region: "ap-south-1",
});
export async function checkAWSHealth() {
    try {
        const response = await ecs.send(new DescribeClustersCommand({
            clusters: ["deployforge-cluster"],
        }));
        const cluster = response.clusters?.[0];
        return {
            provider: "AWS",
            status: cluster?.status === "ACTIVE"
                ? "HEALTHY"
                : "UNHEALTHY",
            clusterStatus: cluster?.status,
        };
    }
    catch (error) {
        return {
            provider: "AWS",
            status: "UNHEALTHY",
            error: error.message,
        };
    }
}
import { ServicesClient } from "@google-cloud/run";
const client = new ServicesClient();
export async function checkGCPHealth() {
    try {
        const [service] = await client.getService({
            name: "projects/my-project-deployforge-gcp/locations/asia-south1/services/df-project-5",
        });
        return {
            provider: "GCP",
            status: service.terminalCondition?.state === "CONDITION_SUCCEEDED"
                ? "HEALTHY"
                : "UNHEALTHY",
        };
    }
    catch (error) {
        return {
            provider: "GCP",
            status: "UNHEALTHY",
            error: error.message,
        };
    }
}
//# sourceMappingURL=HealthCheck.js.map