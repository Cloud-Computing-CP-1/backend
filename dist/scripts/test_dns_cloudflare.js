import dotenv from "dotenv";
dotenv.config();
// Unit test validation logic for ChangeDnsOfCloudFlare
function validateDnsInput(hostname, target, cloud_provider) {
    if (!hostname) {
        throw new Error("hostname is required");
    }
    const cleanHostname = String(hostname).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    let provider = String(cloud_provider || "").toUpperCase();
    if (!provider) {
        if (target && /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(String(target).trim())) {
            provider = "GCP";
        }
        else {
            provider = "AWS";
        }
    }
    let recordType;
    let defaultTarget = "";
    if (provider === "AWS") {
        recordType = "CNAME";
        defaultTarget = "deployforge-alb-445677273.ap-south-1.elb.amazonaws.com";
    }
    else if (provider === "GCP") {
        recordType = "A";
        defaultTarget = "8.233.220.52";
    }
    else {
        throw new Error("Unsupported cloud provider. Supported: AWS, GCP");
    }
    const rawTarget = target || defaultTarget;
    const cleanTarget = String(rawTarget).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    if (recordType === "A" &&
        !/^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(cleanTarget)) {
        throw new Error("GCP target must be a valid IPv4 address");
    }
    const recordData = {
        type: recordType,
        name: cleanHostname,
        content: cleanTarget,
        ttl: 1,
        proxied: false,
    };
    return { provider, recordType, cleanHostname, cleanTarget, recordData };
}
console.log("=== RUNNING CLOUDFLARE DNS RECORD TESTS ===\n");
// Test 1: GCP A Record with target 8.233.220.52
const gcpResult = validateDnsInput("*.deployforge.online", "8.233.220.52", "GCP");
console.log("GCP Test Result:", gcpResult);
if (gcpResult.recordType !== "A" || gcpResult.cleanTarget !== "8.233.220.52" || gcpResult.recordData.type !== "A") {
    throw new Error("GCP A record test failed!");
}
console.log("✓ Test 1 Passed: GCP correctly builds type 'A' with IP '8.233.220.52'.\n");
// Test 2: AWS CNAME Record
const awsResult = validateDnsInput("*.deployforge.online", "deployforge-alb-445677273.ap-south-1.elb.amazonaws.com", "AWS");
console.log("AWS Test Result:", awsResult);
if (awsResult.recordType !== "CNAME" || awsResult.recordData.type !== "CNAME") {
    throw new Error("AWS CNAME record test failed!");
}
console.log("✓ Test 2 Passed: AWS correctly builds type 'CNAME'.\n");
// Test 3: GCP Invalid IPv4 Rejection
try {
    validateDnsInput("*.deployforge.online", "invalid-ip-string", "GCP");
    throw new Error("Should have thrown validation error for non-IPv4 GCP target");
}
catch (e) {
    if (e.message.includes("GCP target must be a valid IPv4 address")) {
        console.log("✓ Test 3 Passed: Invalid IPv4 correctly rejected for GCP.");
    }
    else {
        throw e;
    }
}
// Test 4: Default fallback targets
const gcpDefault = validateDnsInput("project-5.deployforge.online", undefined, "GCP");
if (gcpDefault.cleanTarget !== "8.233.220.52" || gcpDefault.recordType !== "A") {
    throw new Error("GCP default target test failed!");
}
console.log("✓ Test 4 Passed: Default GCP target correctly falls back to 8.233.220.52.");
console.log("\n=== ALL CLOUDFLARE DNS UNIT TESTS PASSED! ===");
//# sourceMappingURL=test_dns_cloudflare.js.map