import { Check_Aws_Health, Check_GCP_Health } from "./HealthCheck_Classes.js";
export var Provider_Name;
(function (Provider_Name) {
    Provider_Name["AWS"] = "AWS";
    Provider_Name["GCP"] = "GCP";
})(Provider_Name || (Provider_Name = {}));
export class HealthCheckFactory {
    static Check_Health_Of_Cloud(Provider_Name) {
        if (Provider_Name == "AWS") {
            return new Check_Aws_Health();
        }
        else if (Provider_Name == "GCP") {
            return new Check_GCP_Health();
        }
    }
}
//# sourceMappingURL=HealthCheckFactory.js.map