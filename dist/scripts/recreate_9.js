import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { servicesClient } from "../service/GCPDeploymentService/gcpClient.js";
import { CloudRunService } from "../service/GCPDeploymentService/CloudRunService.js";
async function main() {
    console.log("Deleting broken df-project-9...");
    try {
        const [op] = await servicesClient.deleteService({
            name: "projects/my-project-deployforge-gcp/locations/asia-south1/services/df-project-9"
        });
        await op.promise();
        console.log("Deleted broken df-project-9");
    }
    catch (e) {
        console.log("Delete error:", e.message);
    }
    console.log("Now creating fresh df-project-9...");
    const service = new CloudRunService();
    const testImage = "index.docker.io/20051404/person_project:digital_twin_iot-main-1794751119";
    const res = await service.deployService("df-project-9", testImage, 80, []);
    console.log("SUCCESSFULLY CREATED FRESH df-project-9:", res);
}
main().then(() => process.exit(0)).catch(e => { console.error("FAILED:", e); process.exit(1); });
//# sourceMappingURL=recreate_9.js.map