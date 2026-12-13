import { type Request, type Response } from "express";
export declare const getAllCloude_Providers: (req: Request, res: Response) => Promise<Response<any, Record<string, any>>>;
export declare const is_stop_start_Providers: (req: Request, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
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