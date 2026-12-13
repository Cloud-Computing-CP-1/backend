import { Provider_Name } from "./HealthCheckFactory.js";
export interface CloudHealthResult {
    provider: Provider_Name;
    status: "HEALTHY" | "UNHEALTHY";
    clusterStatus?: string | undefined;
    error?: any;
}
export declare abstract class Health_Check_Of_Cloud {
    abstract Check_Health_Of_Cloud(): Promise<CloudHealthResult>;
}
export declare class Check_Aws_Health extends Health_Check_Of_Cloud {
    Check_Health_Of_Cloud(): Promise<CloudHealthResult>;
}
export declare class Check_GCP_Health extends Health_Check_Of_Cloud {
    Check_Health_Of_Cloud(): Promise<CloudHealthResult>;
}
//# sourceMappingURL=HealthCheck_Classes.d.ts.map