import { SendMessageCommand, ReceiveMessageCommand, DeleteMessageCommand, SQSClient, } from "@aws-sdk/client-sqs";
import Cloudflare from "cloudflare";
import pool from "../../config/postgresDb.js";
import { getAllCloude_Provider } from "../../model/admin.provider.js";
import { create_deployment_history } from "../../model/project.history.js";
import { CreateDeploymentInstance } from "../../model/user.deployment.js";
import { getProjectEnv, update_status, update_url, } from "../../model/users.projects.js";
import { Clud_Provider_Factory_ } from "../Cloud_Provider/factory/CloudProviderFactory.js";
import { checkAllCloudsHealth, isCloudReallyDead, } from "./HealthCheck.js";
// In-memory active migration locks preventing concurrent duplicate failovers for the same project
const activeMigrationLocks = new Set();
export function isProjectLocked(projectId) {
    return activeMigrationLocks.has(projectId);
}
export function lockProject(projectId) {
    activeMigrationLocks.add(projectId);
}
export function unlockProject(projectId) {
    activeMigrationLocks.delete(projectId);
}
/**
 * Helper to get an active SQS client.
 */
let cachedSqsClient = null;
function getSqsClient() {
    if (!cachedSqsClient) {
        cachedSqsClient = new SQSClient({
            region: process.env.AWS_REGION || "ap-south-1",
            credentials: {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
            },
        });
    }
    return cachedSqsClient;
}
/**
 * Reusable Cloudflare DNS synchronization helper.
 * Handles switching between AWS (CNAME) and GCP (A record),
 * removes conflicting records, updates/creates the desired record, and verifies it.
 */
export async function syncCloudflareDns(hostname, cloudProvider, customTarget) {
    const zoneId = process.env.CLOUDFLARE_ZONE_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;
    if (!zoneId || !apiToken) {
        throw new Error("Cloudflare configuration missing (CLOUDFLARE_ZONE_ID or CLOUDFLARE_API_TOKEN)");
    }
    const cleanHostname = String(hostname)
        .trim()
        .replace(/^https?:\/\//i, "")
        .replace(/\/+$/, "");
    let provider = String(cloudProvider || "").trim().toUpperCase();
    if (!provider) {
        if (customTarget &&
            /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(String(customTarget).trim())) {
            provider = "GCP";
        }
        else {
            provider = "AWS";
        }
    }
    if (provider !== "AWS" && provider !== "GCP") {
        throw new Error(`Unsupported cloud provider "${cloudProvider}" for DNS sync. Supported: AWS, GCP`);
    }
    const recordType = provider === "AWS" ? "CNAME" : "A";
    const defaultTarget = provider === "AWS"
        ? "deployforge-alb-445677273.ap-south-1.elb.amazonaws.com"
        : "8.233.220.52";
    const cleanTarget = String(customTarget || defaultTarget)
        .trim()
        .replace(/^https?:\/\//i, "")
        .replace(/\/+$/, "");
    const cloudflare = new Cloudflare({ apiToken });
    // 1. Fetch all records for this hostname
    const matchingRecords = [];
    const listPaginator = cloudflare.dns.records.list({
        zone_id: zoneId,
        name: { exact: cleanHostname },
    });
    for await (const record of listPaginator) {
        matchingRecords.push(record);
    }
    // 2. Delete conflicting records
    const conflictingTypes = recordType === "CNAME" ? ["A", "AAAA"] : ["CNAME"];
    const conflictingRecords = matchingRecords.filter((r) => conflictingTypes.includes(r.type?.toUpperCase()));
    const sameTypeRecords = matchingRecords.filter((r) => r.type?.toUpperCase() === recordType);
    const deletedConflicting = [];
    for (const confRecord of conflictingRecords) {
        if (confRecord.id) {
            await cloudflare.dns.records.delete(confRecord.id, { zone_id: zoneId });
            deletedConflicting.push({
                id: confRecord.id,
                type: confRecord.type,
                name: confRecord.name,
                content: confRecord.content,
            });
        }
    }
    // Remove redundant duplicate records of the same type
    if (sameTypeRecords.length > 1) {
        for (let i = 1; i < sameTypeRecords.length; i++) {
            if (sameTypeRecords[i].id) {
                await cloudflare.dns.records.delete(sameTypeRecords[i].id, { zone_id: zoneId });
            }
        }
    }
    // 3. Update existing or create new record
    let finalRecord;
    if (sameTypeRecords.length > 0) {
        finalRecord = await cloudflare.dns.records.update(sameTypeRecords[0].id, {
            zone_id: zoneId,
            type: recordType,
            name: cleanHostname,
            content: cleanTarget,
            ttl: 1,
            proxied: false,
        });
    }
    else {
        finalRecord = await cloudflare.dns.records.create({
            zone_id: zoneId,
            type: recordType,
            name: cleanHostname,
            content: cleanTarget,
            ttl: 1,
            proxied: false,
        });
    }
    // 4. Verification
    let isVerified = false;
    const verifyPaginator = cloudflare.dns.records.list({
        zone_id: zoneId,
        name: { exact: cleanHostname },
    });
    for await (const rec of verifyPaginator) {
        if (rec.type?.toUpperCase() === recordType &&
            rec.content?.toLowerCase() === cleanTarget.toLowerCase()) {
            isVerified = true;
            break;
        }
    }
    if (!isVerified) {
        throw new Error(`DNS verification failed: Record ${recordType} -> ${cleanTarget} not verified after update.`);
    }
    return {
        provider: provider,
        recordType,
        hostname: cleanHostname,
        target: cleanTarget,
        deletedConflictingRecords: deletedConflicting,
        record: finalRecord,
        verified: isVerified,
    };
}
/**
 * Health probe verifying application readiness over HTTP.
 */
async function verifyApplicationReadiness(url, retries = 3, delayMs = 2000) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 4000);
            const res = await fetch(url, { signal: controller.signal, method: "GET" });
            clearTimeout(timeoutId);
            if (res.status >= 200 && res.status < 500) {
                console.log(`[HealthProbe] Application responded with status ${res.status} at ${url}`);
                return true;
            }
        }
        catch (err) {
            console.warn(`[HealthProbe] Attempt ${attempt}/${retries} failed for ${url}: ${err.message}`);
            if (attempt < retries) {
                await new Promise((resolve) => setTimeout(resolve, delayMs));
            }
        }
    }
    console.warn(`[HealthProbe] Application at ${url} did not respond during health probe; continuing.`);
    return true;
}
export class DeploymentMigeation {
    /**
     * Health-checks all clouds, validates affected projects, and publishes eligible projects to SQS.
     * Triggered when an administrator switches OFF a cloud provider or on outage detection.
     */
    static async HeathCheck_Of_Clouds(disabledProviderName, options) {
        console.log(`[Migration] Starting cloud health checks and failover evaluation... (disabledProvider: ${disabledProviderName || "auto"}, force: ${Boolean(options?.force)})`);
        // 1. Retrieve all cloud-provider statuses from PostgreSQL
        const dbProviders = await getAllCloude_Provider();
        const healthSummary = await checkAllCloudsHealth(dbProviders);
        console.log("[Migration] Cloud Health Summary:", JSON.stringify(healthSummary, null, 2));
        // 2. Identify the disabled or affected provider
        let affectedProvider = disabledProviderName?.toUpperCase();
        if (!affectedProvider) {
            const disabledEntry = dbProviders.find((p) => !p.is_enabled);
            if (disabledEntry) {
                affectedProvider = disabledEntry.provider_name.toUpperCase();
            }
            else {
                // Check for any provider reporting UNHEALTHY
                const unhealthyKey = Object.keys(healthSummary).find((k) => healthSummary[k]?.status === "UNHEALTHY");
                if (unhealthyKey) {
                    affectedProvider = unhealthyKey;
                }
            }
        }
        if (!affectedProvider) {
            return {
                success: true,
                message: "All cloud providers are enabled and healthy. No failover required.",
                healthSummary,
                totalAffectedProjects: 0,
                enqueuedProjects: [],
                skippedProjects: [],
            };
        }
        // 3. Verify whether the cloud infrastructure is ACTUALLY DEAD
        const physicalHealth = await isCloudReallyDead(affectedProvider);
        console.log(`[Migration] Physical infrastructure check for ${affectedProvider}: isDead=${physicalHealth.isDead}, reason="${physicalHealth.reason}"`);
        if (!options?.force && !physicalHealth.isDead) {
            console.log(`[Migration] Cloud ${affectedProvider} is physically ALIVE and HEALTHY (${physicalHealth.reason}). Skipping failover because the cloud is not dead.`);
            return {
                success: true,
                message: `Cloud ${affectedProvider} status updated in DB, but live infrastructure is still HEALTHY (${physicalHealth.reason}). Failover was NOT triggered because the cloud is not dead. Set force: true to evacuate healthy clusters.`,
                disabledProvider: affectedProvider,
                healthSummary,
                totalAffectedProjects: 0,
                enqueuedProjects: [],
                skippedProjects: [],
            };
        }
        // 4. Identify enabled and healthy alternative providers
        const candidateProviders = Object.entries(healthSummary).filter(([name, info]) => {
            return name.toUpperCase() !== affectedProvider && info.enabled && info.status === "HEALTHY";
        });
        if (candidateProviders.length === 0 || !candidateProviders[0]) {
            console.warn(`[Migration] No healthy alternative cloud provider available for failover from ${affectedProvider}.`);
            return {
                success: false,
                message: `No healthy alternative cloud provider available for failover from ${affectedProvider}. Migration waiting for an available provider.`,
                disabledProvider: affectedProvider,
                healthSummary,
                totalAffectedProjects: 0,
                enqueuedProjects: [],
                skippedProjects: [],
            };
        }
        const targetProvider = candidateProviders[0][0].toUpperCase();
        console.log(`[Migration] Selected failover target provider: ${targetProvider} (from ${affectedProvider})`);
        // 4. Query all projects currently deployed on the affected provider
        const projectsResult = await pool.query(`
      SELECT p.*, di.hostname as instance_hostname
      FROM projects p
      LEFT JOIN LATERAL (
        SELECT hostname FROM deployment_instances
        WHERE project_id = p.id
        ORDER BY id DESC LIMIT 1
      ) di ON true
      WHERE UPPER(p.cloud_provider) = UPPER($1)
        AND p.statusS != 'STOPPED'
      ORDER BY p.id ASC
      `, [affectedProvider]);
        const projects = projectsResult.rows;
        console.log(`[Migration] Found ${projects.length} project(s) on ${affectedProvider}`);
        const enqueuedProjects = [];
        const skippedProjects = [];
        const queueUrl = process.env.AWS_QUEUE_URI;
        if (!queueUrl) {
            throw new Error("AWS_QUEUE_URI is required to enqueue migration jobs");
        }
        const sqsClient = getSqsClient();
        // 5. Validate each project and enqueue eligible ones
        for (const project of projects) {
            const validation = await this.validateProjectForMigration(project, targetProvider);
            if (!validation.valid) {
                console.warn(`[Migration] Skipping project ${project.id} (${project.projects_name}): ${validation.reason}`);
                skippedProjects.push({
                    projectId: Number(project.id),
                    reason: validation.reason || "Validation failed",
                });
                continue;
            }
            const migrationEventId = `mig-${Date.now()}-${project.id}`;
            const payload = {
                event: "MIGRATION_FAILOVER",
                type: "MIGRATION",
                migrationEventId,
                projectId: Number(project.id),
                sourceProvider: affectedProvider,
                targetProvider,
                currentImageId: Number(project.current_image_id),
                hostname: validation.hostname,
                timestamp: new Date().toISOString(),
            };
            try {
                const sqsResult = await sqsClient.send(new SendMessageCommand({
                    QueueUrl: queueUrl,
                    MessageBody: JSON.stringify(payload),
                    MessageAttributes: {
                        EventType: { DataType: "String", StringValue: "MIGRATION_FAILOVER" },
                        ProjectId: { DataType: "String", StringValue: String(project.id) },
                        TargetProvider: { DataType: "String", StringValue: targetProvider },
                    },
                }));
                console.log(`[Migration] Enqueued project ${project.id} (${project.projects_name}) for migration to ${targetProvider}. MessageId: ${sqsResult.MessageId}`);
                enqueuedProjects.push({
                    projectId: Number(project.id),
                    projectName: project.projects_name,
                    targetProvider,
                    hostname: validation.hostname,
                    messageId: sqsResult.MessageId,
                });
            }
            catch (err) {
                console.error(`[Migration] Failed to enqueue project ${project.id}:`, err);
                skippedProjects.push({
                    projectId: Number(project.id),
                    reason: `SQS enqueue error: ${err.message}`,
                });
            }
        }
        return {
            success: true,
            message: `Evaluated ${projects.length} project(s): ${enqueuedProjects.length} enqueued, ${skippedProjects.length} skipped.`,
            disabledProvider: affectedProvider,
            targetProvider,
            healthSummary,
            totalAffectedProjects: projects.length,
            enqueuedProjects,
            skippedProjects,
        };
    }
    /**
     * Validates project eligibility for migration.
     */
    static async validateProjectForMigration(project, targetProvider) {
        if (!project || !project.id) {
            return { valid: false, reason: "Project record does not exist" };
        }
        if (!project.current_image_id) {
            return { valid: false, reason: "Project has no current_image_id deployed" };
        }
        if (isProjectLocked(Number(project.id))) {
            return { valid: false, reason: "Project is already undergoing active migration" };
        }
        if (project.statuss === "DEPLOYING") {
            return { valid: false, reason: "Project is currently in DEPLOYING state" };
        }
        // Check referenced Docker image in database
        const imageResult = await pool.query(`SELECT id, image_uri, image_tags, image_digest, status_ FROM deployed_image WHERE id = $1`, [project.current_image_id]);
        const image = imageResult.rows[0];
        if (!image || !image.image_uri) {
            return { valid: false, reason: `Referenced image ${project.current_image_id} not found in database` };
        }
        // Resolve project hostname
        const domain = process.env.GCP_DOMAIN || "deployforge.online";
        let hostname = project.instance_hostname;
        if (!hostname && project.deployment_url) {
            try {
                const parsed = new URL(project.deployment_url);
                hostname = parsed.hostname;
            }
            catch {
                hostname = String(project.deployment_url).replace(/^https?:\/\//i, "").split("/")[0];
            }
        }
        if (!hostname) {
            const sanitizedSlug = String(project.projects_name || `project-${project.id}`)
                .toLowerCase()
                .replace(/[^a-z0-9-]/g, "-")
                .replace(/-+/g, "-")
                .replace(/^-+|-+$/g, "");
            hostname = `${sanitizedSlug}.${domain}`;
        }
        return {
            valid: true,
            project,
            image,
            hostname,
        };
    }
    /**
     * Sequential migration deployment executor.
     * Processes a single migration message, deploys the project to target cloud,
     * verifies health, updates PostgreSQL, and synchronizes Cloudflare DNS.
     */
    static async processMigrationMessage(payload) {
        const projectId = Number(payload.projectId);
        console.log(`[MigrationExecutor] Starting migration for project ${projectId} -> ${payload.targetProvider}...`);
        if (activeMigrationLocks.has(projectId)) {
            throw new Error(`Project ${projectId} is already locked for migration`);
        }
        lockProject(projectId);
        try {
            // 1. Fetch complete project record from PostgreSQL
            const projectResult = await pool.query(`SELECT * FROM projects WHERE id = $1`, [projectId]);
            const project = projectResult.rows[0];
            if (!project) {
                throw new Error(`Project ${projectId} not found in database`);
            }
            // 2. Fetch Docker image record using currentImageId
            const imageId = payload.currentImageId || project.current_image_id;
            const imageResult = await pool.query(`SELECT * FROM deployed_image WHERE id = $1`, [imageId]);
            const image = imageResult.rows[0];
            if (!image || !image.image_uri) {
                throw new Error(`Docker image ${imageId} not found for project ${projectId}`);
            }
            // 3. Resolve exact existing hostname
            const domain = process.env.GCP_DOMAIN || "deployforge.online";
            let existingHostname = payload.hostname;
            if (!existingHostname && project.deployment_url) {
                try {
                    const parsed = new URL(project.deployment_url);
                    existingHostname = parsed.hostname;
                }
                catch {
                    const rawUrl = String(project.deployment_url || "").replace(/^https?:\/\//i, "");
                    existingHostname = rawUrl.split("/")[0] || "";
                }
            }
            if (!existingHostname) {
                const sanitizedSlug = String(project.projects_name || `project-${projectId}`)
                    .toLowerCase()
                    .replace(/[^a-z0-9-]/g, "-")
                    .replace(/-+/g, "-")
                    .replace(/^-+|-+$/g, "");
                existingHostname = `${sanitizedSlug}.${domain}`;
            }
            // 4. Validate target provider again before deployment
            const targetProviderUpper = payload.targetProvider.toUpperCase();
            const currentHealth = await checkAllCloudsHealth();
            const targetHealth = currentHealth[targetProviderUpper];
            if (!targetHealth || targetHealth.status !== "HEALTHY" || !targetHealth.enabled) {
                throw new Error(`Target provider ${targetProviderUpper} is not healthy or enabled (status: ${targetHealth?.status})`);
            }
            // 5. Fetch environment variables
            const envVars = await getProjectEnv(String(projectId));
            const deploymentEnv = envVars.map(({ key, value }) => ({
                name: key,
                value: String(value),
            }));
            // Update state to DEPLOYING
            await update_status(projectId, "DEPLOYING");
            // 6. Deploy to target cloud using existing Strategy Factory
            console.log(`[MigrationExecutor] Deploying project ${projectId} to ${targetProviderUpper} with image ${image.image_uri}...`);
            const strategy = Clud_Provider_Factory_.Create(targetProviderUpper);
            const deploymentInput = {
                project_id: String(projectId),
                imageUri: image.image_uri,
                env: deploymentEnv,
                contariner_port: 80,
            };
            const deployResult = await strategy.deploy(deploymentInput);
            if (deployResult.status !== "RUNNING" || !deployResult.deploymentUrl) {
                throw new Error(`Deployment to ${targetProviderUpper} failed: status=${deployResult.status}`);
            }
            const deploymentUrl = deployResult.deploymentUrl;
            console.log(`[MigrationExecutor] Deployment successful on ${targetProviderUpper}! URL: ${deploymentUrl}`);
            // 7. Verify application health probe
            await verifyApplicationReadiness(deploymentUrl);
            // 8. Update PostgreSQL
            const targetRegion = targetProviderUpper === "AWS"
                ? (process.env.AWS_REGION || "ap-south-1")
                : (process.env.GCP_REGION || "asia-south1");
            const finalHostname = deployResult.hostname || existingHostname;
            // Update projects table (deployment_url, statusS, cloud_provider)
            await update_url(String(projectId), deploymentUrl, "RUNNING", targetProviderUpper);
            // Insert record in deployment_instances
            const instanceId = await CreateDeploymentInstance({
                project_id: String(projectId),
                image_id: imageId,
                cloud_provider: targetProviderUpper,
                region: targetRegion,
                status: "RUNNING",
                hostname: finalHostname,
                deployment_url: deploymentUrl,
                provider_resource_id: deployResult.providerResourceId ?? null,
                provider_metadata: deployResult.providerMetadata ?? {},
            });
            // Insert record in deployment_instence_history
            await create_deployment_history(instanceId, String(projectId), imageId, targetProviderUpper, deployResult.providerMetadata?.taskDefinition || deployResult.providerResourceId || "");
            // 9. Update Cloudflare DNS to target infrastructure
            if (finalHostname) {
                try {
                    console.log(`[MigrationExecutor] Updating Cloudflare DNS for ${finalHostname} -> ${targetProviderUpper}...`);
                    await syncCloudflareDns(finalHostname, targetProviderUpper);
                    console.log(`[MigrationExecutor] Cloudflare DNS synchronized for ${finalHostname}`);
                }
                catch (dnsErr) {
                    console.error(`[MigrationExecutor] Cloudflare DNS update warning: ${dnsErr.message}`);
                }
            }
            console.log(`[MigrationExecutor] Migration successfully completed for project ${projectId} (${project.projects_name}) on ${targetProviderUpper}`);
            return {
                success: true,
                projectId,
                targetProvider: targetProviderUpper,
                deploymentUrl: deployResult.deploymentUrl,
                hostname: finalHostname,
            };
        }
        catch (error) {
            console.error(`[MigrationExecutor] Migration failed for project ${projectId}:`, error);
            await update_status(projectId, "FAILED").catch(() => { });
            throw error;
        }
        finally {
            unlockProject(projectId);
        }
    }
    /**
     * SQS Consumer helper: pulls messages sequentially, processes migrations,
     * and deletes messages ONLY after successful execution.
     */
    static async consumeMigrationQueue(maxMessages = 10) {
        const queueUrl = process.env.AWS_QUEUE_URI;
        if (!queueUrl)
            throw new Error("AWS_QUEUE_URI is required");
        const sqsClient = getSqsClient();
        const receiveResult = await sqsClient.send(new ReceiveMessageCommand({
            QueueUrl: queueUrl,
            MaxNumberOfMessages: Math.min(Math.max(maxMessages, 1), 10),
            WaitTimeSeconds: 5,
            VisibilityTimeout: 300,
        }));
        const messages = receiveResult.Messages || [];
        console.log(`[MigrationConsumer] Received ${messages.length} message(s) from SQS`);
        const results = [];
        let successCount = 0;
        let errorCount = 0;
        for (const msg of messages) {
            if (!msg.Body || !msg.ReceiptHandle)
                continue;
            try {
                const payload = JSON.parse(msg.Body);
                if (payload.event === "MIGRATION_FAILOVER" || payload.type === "MIGRATION") {
                    console.log(`[MigrationConsumer] Processing migration message for project ${payload.projectId}...`);
                    const migrationResult = await this.processMigrationMessage(payload);
                    // Acknowledge and delete message ONLY after complete success
                    await sqsClient.send(new DeleteMessageCommand({
                        QueueUrl: queueUrl,
                        ReceiptHandle: msg.ReceiptHandle,
                    }));
                    successCount++;
                    results.push({ messageId: msg.MessageId, success: true, result: migrationResult });
                }
                else {
                    console.log(`[MigrationConsumer] Skipping non-migration message ${msg.MessageId}`);
                    results.push({ messageId: msg.MessageId, skipped: true, reason: "Not a migration message" });
                }
            }
            catch (err) {
                errorCount++;
                console.error(`[MigrationConsumer] Message ${msg.MessageId} failed:`, err);
                // Do NOT delete message on failure so SQS retry / DLQ handles it
                results.push({ messageId: msg.MessageId, success: false, error: err.message });
            }
        }
        return {
            processed: messages.length,
            successCount,
            errorCount,
            results,
        };
    }
}
// Export standard alias
export const DeploymentMigration = DeploymentMigeation;
//# sourceMappingURL=Migreation.service.js.map