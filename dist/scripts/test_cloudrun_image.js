import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { servicesClient } from "../service/GCPDeploymentService/gcpClient.js";
async function main() {
    try {
        await servicesClient.deleteService({ name: "projects/my-project-deployforge-gcp/locations/asia-south1/services/df-test-person" });
        console.log("Cleaned up df-test-person");
    }
    catch (e) {
        console.log("Cleanup note:", e.message);
    }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
//# sourceMappingURL=test_cloudrun_image.js.map