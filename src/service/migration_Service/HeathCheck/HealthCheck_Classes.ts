import { ServicesClient } from "@google-cloud/run";
import {
  ECSClient,
  DescribeClustersCommand,
} from "@aws-sdk/client-ecs";

import {Provider_Name} from "./HealthCheckFactory.js"
export interface CloudHealthResult {
    provider: Provider_Name;
    status: "HEALTHY" | "UNHEALTHY";
    clusterStatus?:string|undefined,
    error?:any
}
const client = new ServicesClient();

const ecs = new ECSClient({
  region: "ap-south-1",
});
export abstract class Health_Check_Of_Cloud {
  abstract Check_Health_Of_Cloud(): Promise<CloudHealthResult>
}
 export class Check_Aws_Health extends Health_Check_Of_Cloud {
  async Check_Health_Of_Cloud():Promise<CloudHealthResult> {
    try {
      const response = await ecs.send(
        new DescribeClustersCommand({
          clusters: ["deployforge-cluster"],
        })
      );

      const cluster = response.clusters?.[0];

      return {
        provider: Provider_Name.AWS,
        status:
          cluster?.status === "ACTIVE"
            ? "HEALTHY"
            : "UNHEALTHY",
        clusterStatus: cluster?.status,
      };
    } catch (error: any) {
      return {
        provider: Provider_Name.AWS,
        status: "UNHEALTHY",
        error: error.message,
      };
    }
  }
}


export class Check_GCP_Health extends Health_Check_Of_Cloud {
  async Check_Health_Of_Cloud():Promise<CloudHealthResult> {
    try {
      const [service] = await client.getService({
        name: "projects/my-project-deployforge-gcp/locations/asia-south1/services/df-project-5",
      });

      return {
        provider: Provider_Name.GCP,
        status: service.terminalCondition?.state === "CONDITION_SUCCEEDED"
          ? "HEALTHY"
          : "UNHEALTHY",
      };
    } catch (error: any) {
      return {
        provider: Provider_Name.GCP,
        status: "UNHEALTHY",
        error: error.message,
      };
    }
  }
}
