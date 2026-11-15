import dotenv from "dotenv";
dotenv.config({ path: "backend/.env" });
import { GoogleAuth } from "google-auth-library";
import { getClientOptions } from "../service/GCPDeploymentService/gcpClient.js";
async function testGAR() {
    const opts = getClientOptions();
    const auth = new GoogleAuth({
        keyFilename: opts.keyFilename,
        credentials: opts.credentials,
        scopes: ["https://www.googleapis.com/auth/cloud-platform"]
    });
    const client = await auth.getClient();
    const projectId = opts.projectId || "my-project-deployforge-gcp";
    const location = process.env.GCP_REGION || "asia-south1";
    console.log(`Checking Artifact Registry API for project: ${projectId}, location: ${location}`);
    try {
        const url = `https://artifactregistry.googleapis.com/v1/projects/${projectId}/locations/${location}/repositories`;
        const res = await client.request({ url });
        console.log("Repositories response status:", res.status);
        console.log("Repositories data:", JSON.stringify(res.data, null, 2));
    }
    catch (err) {
        console.error("Artifact Registry error:", err.message);
        if (err.response?.data) {
            console.error("Error details:", JSON.stringify(err.response.data, null, 2));
        }
    }
}
testGAR().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
//# sourceMappingURL=test_gar.js.map