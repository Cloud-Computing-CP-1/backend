import { type Request, type Response } from "express";
export declare const getAllCloude_Providers: (req: Request, res: Response) => Promise<Response<any, Record<string, any>>>;
/**
 * Switch cloud provider ON or OFF.
 * When switching OFF:
 * 1. Updates provider status in PostgreSQL.
 * 2. Triggers DeploymentMigeation.HeathCheck_Of_Clouds(disabledProvider).
 * 3. Finds affected projects, validates them, and pushes them to SQS.
 * When switching ON:
 * 1. Updates provider status in PostgreSQL without auto-migrating back.
 */
export declare const is_stop_start_Providers: (req: Request, res: Response) => Promise<Response<any, Record<string, any>>>;
/**
 * Controller to fetch live health check status of all configured cloud providers.
 */
export declare const getCloudHealthStatus: (req: Request, res: Response) => Promise<Response<any, Record<string, any>>>;
/**
 * Consumer API endpoint to poll and process migration messages from SQS sequentially.
 */
export declare const processMigrationQueueController: (req: Request, res: Response) => Promise<Response<any, Record<string, any>>>;
export interface ChangeDnsRequestBody {
    hostname: string;
    target?: string;
    cloud_provider?: "AWS" | "GCP" | string;
}
export interface ChangeDnsResponseData {
    provider: "AWS" | "GCP";
    recordType: "CNAME" | "A";
    hostname: string;
    target: string;
    deletedConflictingRecords: Array<{
        id: string;
        type: string;
        name: string;
        content: string;
    }>;
    record: any;
    verified: boolean;
}
export declare const ChangeDnsOfCloudFlare: (req: Request, res: Response) => Promise<Response<any, Record<string, any>>>;
export declare const GetDnsOfCloudFlare: (req: Request, res: Response) => Promise<Response<any, Record<string, any>>>;
//# sourceMappingURL=admin.controller.d.ts.map