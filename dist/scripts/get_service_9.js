import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { servicesClient } from "../service/GCPDeploymentService/gcpClient.js";
async function main() {
    try {
        const [service] = await servicesClient.getService({
            name: "projects/my-project-deployforge-gcp/locations/asia-south1/services/df-project-9"
        });
        console.log("Service details:", JSON.stringify(service, null, 2));
    }
    catch (e) {
        console.error("Get service error:", e.message);
    }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
//# sourceMappingURL=get_service_9.js.map