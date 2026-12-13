import { HealthCheckFactory } from "../HeathCheck/HealthCheckFactory.js";
import { Provider_Name } from "../HeathCheck/HealthCheckFactory.js"

export class Migration_Service {
     static migrate(project_id: string, provider_name: string) {
       console.log(project_id,provider_name)
     }
}
