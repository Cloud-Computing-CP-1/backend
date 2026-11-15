export declare function validateGcpCredentials(): {
    valid: boolean;
    message?: string;
};
export declare function getClientOptions(): Record<string, any>;
export declare const servicesClient: import("@google-cloud/run/build/src/v2/services_client.js").ServicesClient;
export declare const regionNegClient: import("@google-cloud/compute/build/src/v1/region_network_endpoint_groups_client.js").RegionNetworkEndpointGroupsClient;
export declare const backendServicesClient: import("@google-cloud/compute/build/src/v1/backend_services_client.js").BackendServicesClient;
export declare const urlMapsClient: import("@google-cloud/compute/build/src/v1/url_maps_client.js").UrlMapsClient;
export declare const regionOpsClient: import("@google-cloud/compute/build/src/v1/region_operations_client.js").RegionOperationsClient;
export declare const globalOpsClient: import("@google-cloud/compute/build/src/v1/global_operations_client.js").GlobalOperationsClient;
//# sourceMappingURL=gcpClient.d.ts.map