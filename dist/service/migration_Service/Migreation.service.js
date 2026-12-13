import { HealthCheckFactory } from "./HeathCheck/HealthCheckFactory.js";
import { Provider_Name } from "./HeathCheck/HealthCheckFactory.js";
export class Deployment_Migeation {
    static Heath_Check_Of_Cloud(Provider_Name) {
        const HealthCheckClass = HealthCheckFactory.Check_Health_Of_Cloud(Provider_Name);
        const data = HealthCheckClass?.Check_Health_Of_Cloud();
        console.log(data);
    }
}
//# sourceMappingURL=Migreation.service.js.map