import { exec } from "child_process";
import { promisify } from "util";
import axios from "axios";

const execAsync = promisify(exec);

export class DockerHubSyncService {
    /**
     * Checks if a specific tag exists in the Docker Hub repository via the Docker Hub v2 API.
     */
    public async checkTagExists(repository: string, tag: string): Promise<boolean> {
        const cleanRepo = repository.replace(/^(index\.)?docker\.io\//, "").replace(/\/+$/, "");
        const cleanTag = tag.trim();

        const url = `https://hub.docker.com/v2/repositories/${cleanRepo}/tags/${cleanTag}`;
        try {
            const response = await axios.get(url, { timeout: 7000 });
            return response.status === 200;
        } catch (error: any) {
            if (error.response?.status === 404) {
                return false;
            }
            // If rate limited or timeout, assume false so we ensure push
            console.warn(`[DockerHubSync] Could not verify Docker Hub tag via API (${error.message}). Will attempt sync.`);
            return false;
        }
    }

    /**
     * Ensures that the container image exists on Docker Hub before Cloud Run attempts to pull it.
     * If the image is already on Docker Hub, this is a no-op (verified in ~100ms).
     * If the image is only on AWS ECR Public, it automatically pulls from ECR and pushes to Docker Hub.
     */
    public async ensureImageOnDockerHub(rawImageUri: string, dockerHubUri: string): Promise<void> {
        if (!rawImageUri || !dockerHubUri) {
            return;
        }

        // Extract repository and tag from dockerHubUri
        // Example dockerHubUri: "index.docker.io/20051404/person_project:digital_twin_iot-main-1794746213"
        const cleanDockerHub = dockerHubUri.replace(/^(index\.)?docker\.io\//, "");
        const [repoPart, tagPart] = cleanDockerHub.includes(":")
            ? cleanDockerHub.split(":")
            : [cleanDockerHub, "latest"];
        const repo = repoPart || cleanDockerHub;
        const tag = tagPart || "latest";

        // If source is AWS ECR, always ensure it is pulled and pushed to Docker Hub so all layers are guaranteed present
        const isEcr = rawImageUri.includes("ecr.aws") || rawImageUri.includes("amazonaws.com");

        if (!isEcr) {
            // For non-ECR images, check if tag exists
            const exists = await this.checkTagExists(repo, tag);
            if (exists) {
                console.log(`[DockerHubSync] ✓ Image "${cleanDockerHub}" already exists on Docker Hub. Ready for Cloud Run.`);
                return;
            }
        }

        console.log(`[DockerHubSync] Syncing image "${cleanDockerHub}" from "${rawImageUri}" to Docker Hub...`);

        try {
            // Optional Docker Hub login if credentials are provided in env
            const username = process.env.DOCKER_HUB_USERNAME || process.env.DOCKER_USERNAME;
            const password = process.env.DOCKER_HUB_PASSWORD || process.env.DOCKER_HUB_TOKEN || process.env.DOCKER_PASSWORD;

            if (username && password) {
                console.log(`[DockerHubSync] Logging into Docker Hub as ${username}...`);
                await execAsync(`docker login -u "${username}" -p "${password}"`);
            }

            // 1. Pull from source registry (AWS ECR Public)
            console.log(`[DockerHubSync] 1/3 Pulling source image: ${rawImageUri}...`);
            await execAsync(`docker pull ${rawImageUri}`);

            // 2. Tag with target Docker Hub repo & tag
            console.log(`[DockerHubSync] 2/3 Tagging image as ${cleanDockerHub}...`);
            await execAsync(`docker tag ${rawImageUri} ${cleanDockerHub}`);

            // 3. Push to Docker Hub
            console.log(`[DockerHubSync] 3/3 Pushing to Docker Hub: ${cleanDockerHub}...`);
            await execAsync(`docker push ${cleanDockerHub}`);

            console.log(`[DockerHubSync] ✓ Successfully synced and pushed "${cleanDockerHub}" to Docker Hub!`);

            // Wait 10s for Docker Hub global manifest replication so Google's mirror.gcr.io finds it immediately
            console.log(`[DockerHubSync] Waiting 10s for Docker Hub CDN cache sync to mirror.gcr.io...`);
            await new Promise((resolve) => setTimeout(resolve, 10000));
        } catch (syncError: any) {
            console.error(`[DockerHubSync] Auto-sync to Docker Hub failed:`, syncError.message || syncError);
            throw new Error(
                `Failed to auto-sync image to Docker Hub for GCP deployment: ${syncError.message || syncError}. ` +
                `Please verify Docker Desktop is running or push ${cleanDockerHub} to Docker Hub manually.`
            );
        }
    }
}
