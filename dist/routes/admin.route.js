import express from "express";
import { getAllCloude_Providers, is_stop_start_Providers, ChangeDnsOfCloudFlare, GetDnsOfCloudFlare, getCloudHealthStatus, processMigrationQueueController, } from "../controller/admin.controller.js";
export const adminRoute = express.Router();
adminRoute.get("/get_all_provider", getAllCloude_Providers);
adminRoute.post("/is_stop_start_Provider", is_stop_start_Providers);
adminRoute.post("/Change-DNS-Record-To-Other-ALB", ChangeDnsOfCloudFlare);
adminRoute.get("/get_dns_record", GetDnsOfCloudFlare);
// Multi-cloud failover & migration pipeline routes
adminRoute.get("/cloud-health", getCloudHealthStatus);
adminRoute.post("/process-migration-queue", processMigrationQueueController);
//# sourceMappingURL=admin.route.js.map