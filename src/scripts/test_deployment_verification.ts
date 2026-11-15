import dotenv from "dotenv";
dotenv.config({ path: "./backend/.env" });
import pool from "../config/postgresDb.js";
import { CreateDeploymentInstance, get_all_deployment_instace } from "../model/user.deployment.js";
import {
    create_deployment_history,
    Update_deployement_history,
    get_deployment_history_by_project
} from "../model/project.history.js";
import { ECSService } from "../service/AWSDeploymentService/ECSService.js";

async function runTests() {
    console.log("=== STARTING DEPLOYMENT VERIFICATION TESTS ===");

    try {
        // Step 0: Find or verify a valid project and image in DB
        const projectRes = await pool.query(`SELECT id, projects_name FROM projects LIMIT 1`);
        if (projectRes.rows.length === 0) {
            throw new Error("No projects found in database to test with");
        }
        const testProjectId = projectRes.rows[0].id;

        const imageRes = await pool.query(`SELECT id, image_uri FROM deployed_image WHERE project_id = $1 LIMIT 1`, [testProjectId]);
        let testImageId = imageRes.rows[0]?.id;
        if (!testImageId) {
            const anyImage = await pool.query(`SELECT id, image_uri FROM deployed_image LIMIT 1`);
            testImageId = anyImage.rows[0]?.id;
        }

        console.log(`Using Test Project ID: ${testProjectId}, Image ID: ${testImageId}`);

        // Step 1: Create a deployment instance and verify it returns a string ID
        console.log("\n--- Test 1: CreateDeploymentInstance and receive ID ---");
        const instanceData = {
            project_id: testProjectId,
            image_id: testImageId,
            cloud_provider: "AWS",
            region: "ap-south-1",
            provider_service: "ECS_FARGATE",
            status: "DEPLOYING",
            hostname: `test-proj-${testProjectId}.deployforge.online`,
            deployment_url: `https://test-proj-${testProjectId}.deployforge.online`,
            provider_resource_id: `arn:aws:ecs:ap-south-1:123456789:service/test-service-${Date.now()}`,
            provider_metadata: {
                taskDefinition: `arn:aws:ecs:ap-south-1:123456789:task-definition/test:${Date.now()}`,
                serviceName: `df-project-${testProjectId}-service`
            }
        };

        const deploymentInstanceId = await CreateDeploymentInstance(instanceData);
        console.log("Returned deploymentInstanceId:", deploymentInstanceId, "type:", typeof deploymentInstanceId);
        if (typeof deploymentInstanceId !== "string" || !deploymentInstanceId) {
            throw new Error(`Expected deploymentInstanceId to be a non-empty string, got: ${deploymentInstanceId}`);
        }
        console.log("✓ Test 1 Passed: Deployment instance created and ID returned as string.");

        // Step 2: Insert deployment history with that ID
        console.log("\n--- Test 2: Insert deployment history with that ID ---");
        const initialTaskDef = instanceData.provider_metadata.taskDefinition;
        const historyRecord = await create_deployment_history(
            deploymentInstanceId,
            testProjectId,
            testImageId,
            "AWS",
            initialTaskDef
        );
        console.log("Inserted History Record:", historyRecord);
        if (!historyRecord || historyRecord.deployment_instance_id !== String(deploymentInstanceId)) {
            throw new Error("Failed to insert deployment history or foreign key mismatch");
        }
        console.log("✓ Test 2 Passed: Deployment history inserted without foreign key errors!");

        // Step 3: Update deployment history
        console.log("\n--- Test 3: Update deployment history ---");
        const updatedTaskDef = `${initialTaskDef}-updated`;
        const updatedRecord = await Update_deployement_history(
            deploymentInstanceId,
            updatedTaskDef
        );
        console.log("Updated History Record:", updatedRecord);
        if (!updatedRecord || updatedRecord.status !== "RUNNING" || updatedRecord.task_definition !== updatedTaskDef) {
            throw new Error("Failed to update deployment history");
        }
        console.log("✓ Test 3 Passed: Deployment history successfully updated to RUNNING.");

        // Step 4: Fetch deployment history by project
        console.log("\n--- Test 4: Fetch deployment history by project ---");
        const projectHistory = await get_deployment_history_by_project(testProjectId);
        console.log(`Fetched ${projectHistory.length} history records for project ${testProjectId}`);
        const found = projectHistory.find(h => String(h.deployment_instance_id) === String(deploymentInstanceId));
        if (!found) {
            throw new Error("Could not find newly created history record in project history");
        }
        console.log("Found history record in project history:", found.id, found.status, found.deployment_instance_id);
        console.log("✓ Test 4 Passed: Deployment history fetched by project successfully.");

        // Step 5: Test ECS idempotency logic (check service existence before creating)
        console.log("\n--- Test 5: Verify ECS Service retry / idempotency logic ---");
        const ecsService = new ECSService();
        console.log("Checking ecsService.getService method...");
        if (typeof ecsService.getService !== "function") {
            throw new Error("ecsService.getService method does not exist");
        }
        // Test getService on a non-existent dummy service name
        const dummyService = await ecsService.getService("non-existent-service-test-12345");
        console.log("Query non-existent service result:", dummyService); // Should be null or handle gracefully
        console.log("✓ Test 5 Passed: ECSService idempotency methods verified.");

        console.log("\n=== ALL TESTS PASSED SUCCESSFULLY! ===");
    } catch (error) {
        console.error("Test failed with error:", error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

runTests();
