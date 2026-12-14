import { find_One_Provider_data, getAllCloude_Provider, stop_Provider_db } from "../model/admin.provider.js";
import { ErrorMessage, SucessMessage } from "../utils/Response.js";
import {} from "express";
import Cloudflare from "cloudflare";
import { Heath_Check_Of_Cloud } from "../service/migration_Service/HeathCheck/mainModuleOfHealthCheck.js";
import { Provider_Name } from "../service/migration_Service/HeathCheck/HealthCheckFactory.js";
import { migration_backGroundJob } from "../workers/Migration_worker/producer.js";
export const getAllCloude_Providers = async (req, res) => {
    try {
        const allCloud_provider_data = await getAllCloude_Provider();
        return SucessMessage(res, 200, "Provder fetch sucesfully", allCloud_provider_data);
    }
    catch (error) {
        return ErrorMessage(res, 503, "Service not unAvailable");
    }
};
export const is_stop_start_Providers = async (req, res) => {
    try {
        const { id, isenable } = req.body;
        const all_data_About_Provider = await find_One_Provider_data(id);
        if (all_data_About_Provider?.provider_name == "AWS" && !isenable) {
            const result = await Heath_Check_Of_Cloud(Provider_Name.AWS);
            if (result.status != "HEALTHY") {
                return ErrorMessage(res, 503, `Cloud provider is ${result.status} No need to Off`);
            }
            else {
                // migreation Script
                const update_Provider = await stop_Provider_db(id, isenable);
                await migration_backGroundJob.Data_pull_and_Pushing(all_data_About_Provider?.provider_name);
                return SucessMessage(res, 200, "provider upadte Sucesfully", update_Provider);
            }
        }
        else if (all_data_About_Provider?.provider_name == "GCP" && !isenable) {
            const result = await Heath_Check_Of_Cloud(Provider_Name.GCP);
            if (result.status == "HEALTHY") {
                return ErrorMessage(res, 504, `Cloud provider is ${result.status} No need to Off`);
            }
            else {
                // migreation Script
                await migration_backGroundJob.Data_pull_and_Pushing(all_data_About_Provider?.provider_name);
                const update_Provider = await stop_Provider_db(id, isenable);
                return SucessMessage(res, 200, "Provder fetch sucesfully", update_Provider);
            }
        }
        else {
            if (all_data_About_Provider?.provider_name == "AWS" && isenable) {
                const result = await Heath_Check_Of_Cloud(Provider_Name.AWS);
                if (result.status == "HEALTHY") {
                    const update_Provider = await stop_Provider_db(id, isenable);
                    return SucessMessage(res, 200, "Provder fetch sucesfully", update_Provider);
                }
                else {
                    return ErrorMessage(res, 504, "Sorry Cloud provider is UNHEALTHY we can not start ");
                }
            }
            else if (all_data_About_Provider?.provider_name == "GCP" && isenable) {
                const result = await Heath_Check_Of_Cloud(Provider_Name.GCP);
                if (result.status == "HEALTHY") {
                    const update_Provider = await stop_Provider_db(id, isenable);
                    return SucessMessage(res, 200, "Provder fetch sucesfully", update_Provider);
                }
                else {
                    return ErrorMessage(res, 504, "Sorry Cloud provider is UNHEALTHY we can not start ON ");
                }
            }
        }
    }
    catch (error) {
        console.log(error);
        return ErrorMessage(res, 503, "Service not unAvailable");
    }
};
export const ChangeDnsOfCloudFlare = async (req, res) => {
    try {
        const { hostname, target, cloud_provider } = req.body;
        const zoneId = process.env.CLOUDFLARE_ZONE_ID;
        const apiToken = process.env.CLOUDFLARE_API_TOKEN;
        if (!hostname) {
            return res.status(400).json({
                success: false,
                message: "hostname is required",
            });
        }
        if (!zoneId || !apiToken) {
            return res.status(500).json({
                success: false,
                message: "Cloudflare configuration missing (CLOUDFLARE_ZONE_ID or CLOUDFLARE_API_TOKEN)",
            });
        }
        // 1. Normalize hostname
        const cleanHostname = String(hostname)
            .trim()
            .replace(/^https?:\/\//i, "")
            .replace(/\/+$/, "");
        // 2. Validate / determine cloud provider
        let provider = String(cloud_provider || "").trim().toUpperCase();
        if (!provider) {
            if (target &&
                /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(String(target).trim())) {
                provider = "GCP";
            }
            else {
                provider = "AWS";
            }
        }
        if (provider !== "AWS" && provider !== "GCP") {
            return res.status(400).json({
                success: false,
                message: `Unsupported cloud provider "${cloud_provider}". Supported providers: AWS, GCP`,
            });
        }
        // 3. Determine DNS record type dynamically: AWS = CNAME, GCP = A
        const recordType = provider === "AWS" ? "CNAME" : "A";
        const defaultTarget = provider === "AWS"
            ? "deployforge-alb-445677273.ap-south-1.elb.amazonaws.com"
            : "8.233.220.52";
        // 4. Normalize target value
        const rawTarget = target || defaultTarget;
        const cleanTarget = String(rawTarget)
            .trim()
            .replace(/^https?:\/\//i, "")
            .replace(/\/+$/, "");
        // 5. Validate GCP target as IPv4
        if (recordType === "A") {
            const ipv4Regex = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
            if (!ipv4Regex.test(cleanTarget)) {
                return res.status(400).json({
                    success: false,
                    message: "GCP target must be a valid IPv4 address (e.g. 8.233.220.52)",
                });
            }
        }
        const cloudflare = new Cloudflare({ apiToken });
        // 6. Find all DNS records for this hostname with full pagination handling
        const matchingRecords = [];
        const listPaginator = cloudflare.dns.records.list({
            zone_id: zoneId,
            name: { exact: cleanHostname },
        });
        for await (const record of listPaginator) {
            matchingRecords.push(record);
        }
        // 7. Partition records:
        // Conflicting records to delete:
        // - If switching to CNAME (AWS): delete existing "A" and "AAAA" records on this hostname
        // - If switching to A (GCP): delete existing "CNAME" records on this hostname
        // - Unrelated records (TXT, MX, NS, etc.) are strictly preserved
        const conflictingTypes = recordType === "CNAME" ? ["A", "AAAA"] : ["CNAME"];
        const conflictingRecords = matchingRecords.filter((r) => conflictingTypes.includes(r.type?.toUpperCase()));
        const sameTypeRecords = matchingRecords.filter((r) => r.type?.toUpperCase() === recordType);
        // 8. Delete conflicting records before creating/updating desired record
        const deletedConflicting = [];
        for (const confRecord of conflictingRecords) {
            if (confRecord.id) {
                await cloudflare.dns.records.delete(confRecord.id, {
                    zone_id: zoneId,
                });
                deletedConflicting.push({
                    id: confRecord.id,
                    type: confRecord.type,
                    name: confRecord.name,
                    content: confRecord.content,
                });
            }
        }
        // Also delete any redundant duplicate records of the same type (keep first to update)
        if (sameTypeRecords.length > 1) {
            for (let i = 1; i < sameTypeRecords.length; i++) {
                if (sameTypeRecords[i].id) {
                    await cloudflare.dns.records.delete(sameTypeRecords[i].id, {
                        zone_id: zoneId,
                    });
                }
            }
        }
        // 9. Update existing matching record if one exists, otherwise create new record
        let finalRecord;
        if (sameTypeRecords.length > 0) {
            const recordToUpdate = sameTypeRecords[0];
            finalRecord = await cloudflare.dns.records.update(recordToUpdate.id, {
                zone_id: zoneId,
                type: recordType,
                name: cleanHostname,
                content: cleanTarget,
                ttl: 1,
                proxied: false,
            });
        }
        else {
            finalRecord = await cloudflare.dns.records.create({
                zone_id: zoneId,
                type: recordType,
                name: cleanHostname,
                content: cleanTarget,
                ttl: 1,
                proxied: false,
            });
        }
        // 10. Verify that the desired DNS record exists with the correct target
        let isVerified = false;
        const verifyPaginator = cloudflare.dns.records.list({
            zone_id: zoneId,
            name: { exact: cleanHostname },
        });
        for await (const rec of verifyPaginator) {
            if (rec.type?.toUpperCase() === recordType &&
                rec.content?.toLowerCase() === cleanTarget.toLowerCase()) {
                isVerified = true;
                break;
            }
        }
        if (!isVerified) {
            return res.status(500).json({
                success: false,
                message: `DNS verification failed: Record ${recordType} -> ${cleanTarget} was not verified in Cloudflare after update.`,
            });
        }
        return res.status(200).json({
            success: true,
            message: `${provider} DNS record set successfully (${recordType} -> ${cleanTarget})`,
            data: {
                provider,
                recordType,
                hostname: cleanHostname,
                target: cleanTarget,
                deletedConflictingRecords: deletedConflicting,
                record: finalRecord,
                verified: isVerified,
            },
        });
    }
    catch (error) {
        console.error("Cloudflare DNS SDK error:", error);
        const errorMessage = error?.message || "Failed to update Cloudflare DNS";
        const statusCode = typeof error?.status === "number" ? error.status : 500;
        return res.status(statusCode).json({
            success: false,
            message: errorMessage,
            error: error?.errors || error?.message || error,
        });
    }
};
export const GetDnsOfCloudFlare = async (req, res) => {
    try {
        const hostname = req.query.hostname;
        const zoneId = process.env.CLOUDFLARE_ZONE_ID;
        const apiToken = process.env.CLOUDFLARE_API_TOKEN;
        if (!zoneId || !apiToken) {
            return res.status(500).json({
                success: false,
                message: "Cloudflare configuration missing (CLOUDFLARE_ZONE_ID or CLOUDFLARE_API_TOKEN)",
            });
        }
        const cloudflare = new Cloudflare({ apiToken });
        const records = [];
        const cleanHostname = hostname
            ? hostname.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")
            : undefined;
        const listParams = { zone_id: zoneId };
        if (cleanHostname) {
            listParams.name = { exact: cleanHostname };
        }
        for await (const record of cloudflare.dns.records.list(listParams)) {
            records.push(record);
        }
        return res.status(200).json({
            success: true,
            data: records,
        });
    }
    catch (error) {
        console.error("Cloudflare DNS fetch error:", error);
        const statusCode = typeof error?.status === "number" ? error.status : 500;
        return res.status(statusCode).json({
            success: false,
            message: "Failed to fetch Cloudflare DNS records",
            error: error?.errors || error?.message || error,
        });
    }
};
//# sourceMappingURL=admin.controller.js.map