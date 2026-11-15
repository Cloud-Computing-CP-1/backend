import {
    ReceiveMessageCommand,
    DeleteMessageCommand,
} from "@aws-sdk/client-sqs";
import { sqs } from "../../index.js";
import { Auto_Deploy } from "../../service/Auto.deploy.service.js";
import { DeploymentMigeation } from "../../service/migration_Service/Migreation.service.js";

interface BuildMessage {
    repoId: number;
    name: string | null;
    email: string | null;
    repoName: string;
    fullName: string;
    cloneUrl: string;
    branch: string;
    commitSha: string;
}

export const startQueueWorker = async () => {
    const queueUrl = process.env.AWS_QUEUE_URI;

    if (!queueUrl) {
        throw new Error("AWS_QUEUE_URI is required");
    }

    while (true) {
        try {
            const { Messages } = await sqs.send(
                new ReceiveMessageCommand({
                    QueueUrl: queueUrl,
                    MaxNumberOfMessages: 1,
                    WaitTimeSeconds: 20,
                    VisibilityTimeout: 300,
                })
            );

            for (const message of Messages ?? []) {
                try {
                    if (!message.Body || !message.ReceiptHandle) {
                        throw new Error("Invalid SQS message");
                    }

                    const rawPayload = JSON.parse(message.Body);

                    // Check if this is a Multi-Cloud Failover Migration event
                    if (rawPayload.event === "MIGRATION_FAILOVER" || rawPayload.type === "MIGRATION") {
                        console.log(
                            `[Worker] Detected migration event for project ${rawPayload.projectId}: ${rawPayload.sourceProvider} -> ${rawPayload.targetProvider}`
                        );
                        await DeploymentMigeation.processMigrationMessage(rawPayload);
                        await sqs.send(
                            new DeleteMessageCommand({
                                QueueUrl: queueUrl,
                                ReceiptHandle: message.ReceiptHandle,
                            })
                        );
                        console.log(`[Worker] Migration message acknowledged and deleted for project ${rawPayload.projectId}`);
                    } else {
                        // Standard build message
                        const payload: BuildMessage = rawPayload;
                        await Auto_Deploy.Porcess_data_Deploye(payload);
                        await sqs.send(
                            new DeleteMessageCommand({
                                QueueUrl: queueUrl,
                                ReceiptHandle: message.ReceiptHandle,
                            })
                        );
                        console.log("[Worker] Build message processed and deleted");
                    }
                } catch (error) {
                    console.error("[Worker] Message processing failed:", error);
                    // Do NOT delete the message on failure to allow SQS retry or DLQ movement
                }
            }
        } catch (error) {
            console.error("[Worker] Queue polling failed:", error);
            await new Promise((resolve) => setTimeout(resolve, 5000));
        }
    }
};
