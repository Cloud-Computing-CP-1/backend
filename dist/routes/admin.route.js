import express from "express";
import { getAllCloude_Providers, is_stop_start_Providers, ChangeDnsOfCloudFlare, GetDnsOfCloudFlare } from "../controller/admin.controller.js";
export const adminRoute = express.Router();
adminRoute.get("/get_all_provider", getAllCloude_Providers);
adminRoute.post("/is_stop_start_Provider", is_stop_start_Providers);
adminRoute.post("/Change-DNS-Record-To-Other-ALB", ChangeDnsOfCloudFlare);
adminRoute.get("/get_dns_record", GetDnsOfCloudFlare);
//# sourceMappingURL=admin.route.js.map