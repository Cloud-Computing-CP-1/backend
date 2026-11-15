import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { servicesClient } from "../service/GCPDeploymentService/gcpClient.js";
async function cleanup() {
    const services = ["df-test-idx", "df-test-bare", "df-test-twin", "df-test-person2"];
    for (const name of services) {
        try {
            await servicesClient.deleteService({
                name: `projects/my-project-deployforge-gcp/locations/asia-south1/services/${name}`
            });
            console.log(`Deleted ${name}`);
        }
        catch (e) {
            // Ignore not found
        }
    }
}
cleanup().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
//# sourceMappingURL=cleanup_tests.js.map