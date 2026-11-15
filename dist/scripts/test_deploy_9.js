import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { CloudRunService } from "../service/GCPDeploymentService/CloudRunService.js";
async function main() {
    const service = new CloudRunService();
    const testImage = "index.docker.io/20051404/person_project:digital_twin_iot-main-1794751119";
    console.log("Testing Cloud Run deployment with image:", testImage);
    try {
        const res = await service.deployService("df-project-9", testImage, 80, []);
        console.log("SUCCESS:", res);
    }
    catch (err) {
        console.error("Cloud Run error message:", err.message);
        console.error("Cloud Run details:", err);
    }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
//# sourceMappingURL=test_deploy_9.js.map