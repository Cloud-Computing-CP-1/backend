import { Check_Aws_Health, Check_GCP_Health, type Health_Check_Of_Cloud } from "./HealthCheck_Classes.js"

export enum Provider_Name {
    AWS = "AWS",
    GCP = "GCP"
}
export class HealthCheckFactory {
    static Check_Health_Of_Cloud(Provider_Name:Provider_Name) {
       if(Provider_Name == "AWS"){
         return new Check_Aws_Health()
       }else if(Provider_Name == "GCP"){
           return new Check_GCP_Health()
       }
    }
}