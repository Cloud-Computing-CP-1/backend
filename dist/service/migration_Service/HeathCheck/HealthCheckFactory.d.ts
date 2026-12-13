import { Check_Aws_Health, Check_GCP_Health } from "./HealthCheck_Classes.js";
export declare enum Provider_Name {
    AWS = "AWS",
    GCP = "GCP"
}
export declare class HealthCheckFactory {
    static Check_Health_Of_Cloud(Provider_Name: Provider_Name): Check_Aws_Health | Check_GCP_Health | undefined;
}
//# sourceMappingURL=HealthCheckFactory.d.ts.map