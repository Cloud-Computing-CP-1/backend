export declare function checkAWSHealth(): Promise<{
    provider: string;
    status: string;
    clusterStatus: string | undefined;
    error?: never;
} | {
    clusterStatus?: never;
    provider: string;
    status: string;
    error: any;
}>;
export declare function checkGCPHealth(): Promise<{
    error?: never;
    provider: string;
    status: string;
} | {
    provider: string;
    status: string;
    error: any;
}>;
//# sourceMappingURL=AwsHealthCheck.d.ts.map