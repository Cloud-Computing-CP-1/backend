import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { CloudRunService } from "../service/GCPDeploymentService/CloudRunService.js";
async function main() {
    const service = new CloudRunService();
    const testImage = "docker.io/20051404/person_project:digital_twin_iot-main-1794750029";
    console.log("Testing Cloud Run deployment with image:", testImage);
    try {
        const res = await service.deployService("df-test-twin", testImage, 80, []);
        console.log("Success:", res);
    }
    catch (err) {
        console.error("Cloud Run error message:", err.message);
        console.error("Cloud Run details:", err);
    }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
//# sourceMappingURL=test_twin.js.map