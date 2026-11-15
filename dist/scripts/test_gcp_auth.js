import { GoogleAuth } from "google-auth-library";
import { ServicesClient } from "@google-cloud/run";
import path from "path";
const resolvedPath = path.resolve(process.cwd(), "credentials/gcp-service-account.json");
const auth = new GoogleAuth({
    keyFile: resolvedPath,
});
const client = new ServicesClient({ authClient: auth });
console.log("Client created without warnings:", !!client);
//# sourceMappingURL=test_gcp_auth.js.map