import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { CloudRunService } from "../service/GCPDeploymentService/CloudRunService.js";
async function testUri(image, name) {
    const service = new CloudRunService();
    console.log(`\nTesting ${name}: ${image}`);
    try {
        const res = await service.deployService(name, image, 80, []);
        console.log("SUCCESS:", res.serviceName);
    }
    catch (e) {
        console.log("FAILED:", e.message);
    }
}
async function main() {
    await testUri("index.docker.io/20051404/person_project:digital_twin_iot-main-1794750029", "df-test-idx");
    await testUri("20051404/person_project:digital_twin_iot-main-1794750029", "df-test-bare");
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
//# sourceMappingURL=test_uris.js.map