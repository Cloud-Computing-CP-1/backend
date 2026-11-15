import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { DockerHubSyncService } from "../service/GCPDeploymentService/DockerHubSyncService.js";
async function main() {
    const sync = new DockerHubSyncService();
    const rawImage = "public.ecr.aws/z9z2q0b8/imageforge/apps:digital_twin_iot-main-1794750029";
    const dockerHubUri = "docker.io/20051404/person_project:digital_twin_iot-main-1794750029";
    console.log("Checking if tag exists...");
    const exists = await sync.checkTagExists("20051404/person_project", "digital_twin_iot-main-1794750029");
    console.log("Exists:", exists);
    console.log("Calling ensureImageOnDockerHub...");
    try {
        await sync.ensureImageOnDockerHub(rawImage, dockerHubUri);
        console.log("Sync completed successfully!");
    }
    catch (err) {
        console.error("Sync failed with error:", err);
    }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
//# sourceMappingURL=debug_sync.js.map