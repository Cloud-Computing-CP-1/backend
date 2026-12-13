
import {
    ReceiveMessageCommand,
    DeleteMessageCommand
} from "@aws-sdk/client-sqs";

import { sqs } from "../../index.js";
import { Migration_Service } from "../../service/migration_Service/Migreations/Migreation.service.js";
import { logger } from "../../logger/Migration_logger.js";

interface MigrationMessage {
    projectId: string;
    providerName: string;
}

export const startMigrationWorker = async () => {
    const queueUrl = process.env.AWS_QUEUE_URI_2;

    if (!queueUrl) {
        throw new Error("AWS_QUEUE_URI_2 is required");
    }

    while (true) {
        try {
            const { Messages } = await sqs.send(
                new ReceiveMessageCommand({
                    QueueUrl: queueUrl,
                    MaxNumberOfMessages: 1,
                    WaitTimeSeconds: 20,
                    VisibilityTimeout: 300
                })
            );

            for (const message of Messages ?? []) {
                try {
                    if (!message.Body || !message.ReceiptHandle) {
                        throw new Error("Invalid migration message");
                    }

                    const payload: MigrationMessage =
                        JSON.parse(message.Body);

                    console.log("Migration processing:", payload);

                    // TODO: Call your migration service here
                    logger.info("Project send for Deplomenment")
                    await Migration_Service.migrate(payload.projectId, payload.providerName);
                    logger.info("Deployment Sucessfully")

                    await sqs.send(
                        new DeleteMessageCommand({
                            QueueUrl: queueUrl,
                            ReceiptHandle: message.ReceiptHandle
                        })
                    );

                    console.log("Migration completed:", payload.projectId);

                } catch (error) {
                    console.error("Migration processing failed:", error);
                }
            }

        } catch (error) {
            console.error("Migration polling failed:", error);

            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    }
};
