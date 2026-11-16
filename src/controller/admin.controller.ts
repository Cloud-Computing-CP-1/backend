import { getAllCloude_Provider, stop_Provider_db } from "../model/admin.provider.js";
import { ErrorMessage, SucessMessage } from "../utils/Response.js";
import { type Request, type Response } from "express";
import Cloudflare from "cloudflare";
import {
  DeploymentMigeation,
  syncCloudflareDns,
  type SyncDnsResult,
} from "../service/migration_Service/Migreation.service.js";
import { checkAllCloudsHealth } from "../service/migration_Service/HealthCheck.js";

export const getAllCloude_Providers = async (req: Request, res: Response) => {
  try {
    const allCloud_provider_data = await getAllCloude_Provider();
    return SucessMessage(res, 200, "Provder fetch sucesfully", allCloud_provider_data);
  } catch (error) {
    return ErrorMessage(res, 503, "Service not unAvailable");
  }
};

/**
 * Switch cloud provider ON or OFF.
 * When switching OFF:
 * 1. Updates provider status in PostgreSQL.
 * 2. Triggers DeploymentMigeation.HeathCheck_Of_Clouds(disabledProvider).
 * 3. Finds affected projects, validates them, and pushes them to SQS.
 * When switching ON:
 * 1. Updates provider status in PostgreSQL without auto-migrating back.
 */
export const is_stop_start_Providers = async (req: Request, res: Response) => {
  try {
    const { id, isenable } = req.body;
    const isEnabledBool = Boolean(isenable === true || isenable === "true");

    const allCloud_provider_data = await stop_Provider_db(id, isEnabledBool);

    // If disabled (switched OFF), trigger multi-cloud failover pipeline
    if (!isEnabledBool) {
      const providerName = allCloud_provider_data?.[0]?.provider_name;
      const force = Boolean(req.body?.force === true || req.body?.force === "true");
      const migrationResult = await DeploymentMigeation.HeathCheck_Of_Clouds(providerName, { force });

      return SucessMessage(
        res,
        200,
        migrationResult.message,
        {
          provider: allCloud_provider_data,
          migration: migrationResult,
        }
      );
    }

    // Switched ON: do not auto-failback unless explicit workflow is invoked
    return SucessMessage(
      res,
      200,
      "Provider enabled successfully (failback requires explicit workflow)",
      allCloud_provider_data
    );
  } catch (error: any) {
    console.error("[AdminController] Error in is_stop_start_Providers:", error);
    return ErrorMessage(res, 503, error?.message || "Service not unAvailable");
  }
};

/**
 * Controller to fetch live health check status of all configured cloud providers.
 */
export const getCloudHealthStatus = async (req: Request, res: Response) => {
  try {
    const health = await checkAllCloudsHealth();
    return SucessMessage(res, 200, "Cloud health status retrieved successfully", health);
  } catch (error: any) {
    console.error("[AdminController] Error checking cloud health:", error);
    return ErrorMessage(res, 500, error?.message || "Failed to check cloud health");
  }
};

/**
 * Consumer API endpoint to poll and process migration messages from SQS sequentially.
 */
export const processMigrationQueueController = async (req: Request, res: Response) => {
  try {
    const maxMessages = Number(req.body?.maxMessages || req.query?.maxMessages || 5);
    const result = await DeploymentMigeation.consumeMigrationQueue(maxMessages);

    return SucessMessage(res, 200, "Migration queue processed", result);
  } catch (error: any) {
    console.error("[AdminController] Error processing migration queue:", error);
    return ErrorMessage(res, 500, error?.message || "Failed to process migration queue");
  }
};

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
  deletedConflictingRecords: Array<{ id: string; type: string; name: string; content: string }>;
  record: any;
  verified: boolean;
}

export const ChangeDnsOfCloudFlare = async (
  req: Request,
  res: Response
) => {
  try {
    const { hostname, target, cloud_provider } = req.body as ChangeDnsRequestBody;

    if (!hostname) {
      return res.status(400).json({
        success: false,
        message: "hostname is required",
      });
    }

    const dnsResult: SyncDnsResult = await syncCloudflareDns(hostname, cloud_provider, target);

    return res.status(200).json({
      success: true,
      message: `${dnsResult.provider} DNS record set successfully (${dnsResult.recordType} -> ${dnsResult.target})`,
      data: dnsResult,
    });
  } catch (error: any) {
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

export const GetDnsOfCloudFlare = async (
  req: Request,
  res: Response
) => {
  try {
    const hostname = req.query.hostname as string | undefined;
    const zoneId = process.env.CLOUDFLARE_ZONE_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    if (!zoneId || !apiToken) {
      return res.status(500).json({
        success: false,
        message: "Cloudflare configuration missing (CLOUDFLARE_ZONE_ID or CLOUDFLARE_API_TOKEN)",
      });
    }

    const cloudflare = new Cloudflare({ apiToken });
    const records: any[] = [];

    const cleanHostname = hostname
      ? hostname.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")
      : undefined;

    const listParams: any = { zone_id: zoneId };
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
  } catch (error: any) {
    console.error("Cloudflare DNS fetch error:", error);

    const statusCode = typeof error?.status === "number" ? error.status : 500;
    return res.status(statusCode).json({
      success: false,
      message: "Failed to fetch Cloudflare DNS records",
      error: error?.errors || error?.message || error,
    });
  }
};
