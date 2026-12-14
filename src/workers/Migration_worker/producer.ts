import { SendMessageCommand } from "@aws-sdk/client-sqs";
import { sqs } from "../../index.js";
import { fetch_All_project } from "../../model/users.projects.js";
import { logger } from "../../logger/Migration_logger.js";
import { getAllCloude_Provider } from "../../model/admin.provider.js";

export class migration_backGroundJob {
    static async Data_pull_and_Pushing(Provider_name: string) {
        try {
            const result = await fetch_All_project(Provider_name)
            const providers =
                await getAllCloude_Provider();
            const provider =
                providers.find(p => p.is_enabled === true);
            if (!provider) {
                throw new Error("No cloud provider is enabled");
            }
            const providerName = provider.provider_name;
            await Promise.all(result.map(async (data) => {
                await sqs.send(
                    new SendMessageCommand({
                        QueueUrl: process.env.AWS_QUEUE_URI_2!,
                        MessageBody: JSON.stringify({
                            projectId: data.id,
                            providerName: providerName
                        })
                    })
                )
                logger.info(`Migration message sent: Project ID ${data.id}`);
            }))
            logger.info(`All migration messages sent for ${providerName}`);
        } catch (error) {
            logger.error(`Migration queue error: ${String(error)}`);
            console.log("BackGround Job Error data pushing to the Queue")
            throw error
        }
    }
}