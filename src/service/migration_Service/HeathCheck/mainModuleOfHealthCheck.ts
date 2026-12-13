import type { CloudHealthResult } from "./HealthCheck_Classes.js"
import { HealthCheckFactory, Provider_Name } from "./HealthCheckFactory.js"

export const Heath_Check_Of_Cloud = async(Provider_Name: Provider_Name):Promise<CloudHealthResult>  => {
    const HealthCheckClass = HealthCheckFactory.Check_Health_Of_Cloud(Provider_Name)
    if (!HealthCheckClass) {
        throw new Error(`Health check not found for provider: ${Provider_Name}`);
    }
    const result_Of_Health_Check = await HealthCheckClass?.Check_Health_Of_Cloud()
    return result_Of_Health_Check
}