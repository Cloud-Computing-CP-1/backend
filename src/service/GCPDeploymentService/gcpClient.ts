import { ServicesClient } from "@google-cloud/run";
import {
    RegionNetworkEndpointGroupsClient,
    BackendServicesClient,
    UrlMapsClient,
    RegionOperationsClient,
    GlobalOperationsClient
} from "@google-cloud/compute";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";

dotenv.config();

function resolveCredentialsPath(): string | null {
    const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.GCP_KEY_FILE || "./credentials/gcp-service-account.json";

    // 1. Direct absolute or relative check
    if (path.isAbsolute(credPath) && fs.existsSync(credPath)) {
        return credPath;
    }

    const fromCwd = path.resolve(process.cwd(), credPath);
    if (fs.existsSync(fromCwd)) {
        return fromCwd;
    }

    // 2. Relative to backend directory if process running from project root
    const fromBackend = path.resolve(process.cwd(), "backend", credPath);
    if (fs.existsSync(fromBackend)) {
        return fromBackend;
    }

    // 3. Fallback standard known locations
    const candidatePaths = [
        path.resolve(process.cwd(), "backend/credentials/gcp-service-account.json"),
        path.resolve(process.cwd(), "credentials/gcp-service-account.json"),
        path.resolve(process.cwd(), "../credentials/gcp-service-account.json"),
    ];

    for (const p of candidatePaths) {
        if (fs.existsSync(p)) {
            return p;
        }
    }

    return null;
}

export function validateGcpCredentials(): { valid: boolean; message?: string } {
    if (process.env.GCP_CREDENTIALS_JSON || process.env.GCP_SERVICE_ACCOUNT_KEY) {
        return { valid: true };
    }
    if (process.env.GCP_CLIENT_EMAIL && process.env.GCP_PRIVATE_KEY) {
        return { valid: true };
    }

    const resolved = resolveCredentialsPath();
    if (resolved) {
        return { valid: true };
    }

    return {
        valid: false,
        message: "No GCP credentials configured. Please place your service account JSON file at backend/credentials/gcp-service-account.json or set GOOGLE_APPLICATION_CREDENTIALS / GCP_CREDENTIALS_JSON in backend/.env",
    };
}

export function getClientOptions() {
    const options: Record<string, any> = {};

    if (process.env.GCP_PROJECT_ID) {
        options.projectId = process.env.GCP_PROJECT_ID;
    }

    // 1. Inline JSON credentials string in env
    const inlineJson = process.env.GCP_CREDENTIALS_JSON || process.env.GCP_SERVICE_ACCOUNT_KEY;
    if (inlineJson) {
        try {
            const parsed = JSON.parse(inlineJson);
            options.credentials = parsed;
            if (parsed.project_id && !options.projectId) {
                options.projectId = parsed.project_id;
            }
            return options;
        } catch (e) {
            console.error("[GCP Auth] Failed to parse GCP_CREDENTIALS_JSON in environment variable:", e);
        }
    }

    // 2. Individual email + private key in env
    if (process.env.GCP_CLIENT_EMAIL && process.env.GCP_PRIVATE_KEY) {
        options.credentials = {
            client_email: process.env.GCP_CLIENT_EMAIL,
            private_key: process.env.GCP_PRIVATE_KEY.replace(/\\n/g, "\n"),
        };
        return options;
    }

    // 3. Credentials file path
    const resolvedPath = resolveCredentialsPath();
    if (resolvedPath) {
        options.keyFilename = resolvedPath;
        process.env.GOOGLE_APPLICATION_CREDENTIALS = resolvedPath;

        // Auto-extract project_id from key file if not set in env
        try {
            const keyData = JSON.parse(fs.readFileSync(resolvedPath, "utf-8"));
            if (keyData.project_id && !options.projectId) {
                options.projectId = keyData.project_id;
            }
        } catch {
            // Ignore parse errors, keyFilename is set
        }
    } else {
        // Delete from process.env if invalid path so google-auth-library doesn't crash on broken path
        delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    }

    return options;
}

const options = getClientOptions();

export const servicesClient = new ServicesClient(options);
export const regionNegClient = new RegionNetworkEndpointGroupsClient(options);
export const backendServicesClient = new BackendServicesClient(options);
export const urlMapsClient = new UrlMapsClient(options);
export const regionOpsClient = new RegionOperationsClient(options);
export const globalOpsClient = new GlobalOperationsClient(options);
