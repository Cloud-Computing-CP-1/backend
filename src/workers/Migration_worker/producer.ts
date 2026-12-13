import { SendMessageCommand } from "@aws-sdk/client-sqs";
import { sqs } from "../../index.js";
import { fetch_All_project } from "../../model/users.projects.js";
import { logger } from "../../logger/Migration_logger.js";

export class migration_backGroundJob {
    static async Data_pull_and_Pushing(Provider_name: string) {
        try {
            const result = await fetch_All_project(Provider_name)
            await Promise.all(result.map(async (data) => {
                await sqs.send(
                    new SendMessageCommand({
                        QueueUrl: process.env.AWS_QUEUE_URI_2!,
                        MessageBody: JSON.stringify({
                            projectId: data.id,
                            providerName: Provider_name
                        })
                    })
                )
                logger.info(`Migration message sent: Project ID ${data.id}`);
            }))
            logger.info(`All migration messages sent for ${Provider_name}`);
        } catch (error) {
            logger.error(`Migration queue error: ${String(error)}`);
            console.log("BackGround Job Error data pushing to the Queue")
            throw error
        }
    }
}