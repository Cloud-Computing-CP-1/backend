import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { CloudRunService } from "../service/GCPDeploymentService/CloudRunService.js";
async function main() {
    const service = new CloudRunService();
    const testImage = "20051404/person_project:digital_twin_iot-main-1794751119";
    console.log("Deploying fresh service df-test-1119 with image:", testImage);
    const res = await service.deployService("df-test-1119", testImage, 80, []);
    console.log("SUCCESS:", res);
}
main().then(() => process.exit(0)).catch(e => { console.error("FAILED:", e.message); process.exit(1); });
//# sourceMappingURL=test_1119_fresh.js.map