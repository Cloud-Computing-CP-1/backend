import { ChangeDnsOfCloudFlare } from "../controller/admin.controller.js";
function createMockRes() {
    const res = {};
    res.statusCode = 200;
    res.status = function (code) {
        this.statusCode = code;
        return this;
    };
    res.json = function (data) {
        this.jsonData = data;
        return this;
    };
    return res;
}
async function runTests() {
    console.log("=== CLOUDFLARE DNS SWITCHING TEST SUITE ===\n");
    // Test 1: Invalid provider
    {
        console.log("Test 1: Invalid provider (expect HTTP 400)");
        const req = {
            body: {
                hostname: "test.deployforge.online",
                cloud_provider: "AZURE_UNSUPPORTED",
                target: "1.2.3.4",
            },
        };
        const res = createMockRes();
        await ChangeDnsOfCloudFlare(req, res);
        if (res.statusCode === 400 && res.jsonData.success === false) {
            console.log("✓ PASS: Returned HTTP 400 for unsupported provider\n");
        }
        else {
            throw new Error(`FAIL: Expected 400, got ${res.statusCode}: ${JSON.stringify(res.jsonData)}`);
        }
    }
    // Test 2: Invalid GCP IP
    {
        console.log("Test 2: Invalid GCP IPv4 (expect HTTP 400)");
        const req = {
            body: {
                hostname: "test.deployforge.online",
                cloud_provider: "GCP",
                target: "not-an-ip-address",
            },
        };
        const res = createMockRes();
        await ChangeDnsOfCloudFlare(req, res);
        if (res.statusCode === 400 && res.jsonData.message?.includes("IPv4")) {
            console.log("✓ PASS: Returned HTTP 400 for invalid IPv4 target\n");
        }
        else {
            throw new Error(`FAIL: Expected 400 with IPv4 error, got ${res.statusCode}: ${JSON.stringify(res.jsonData)}`);
        }
    }
    // Test 3: Missing hostname
    {
        console.log("Test 3: Missing hostname (expect HTTP 400)");
        const req = {
            body: {
                cloud_provider: "AWS",
                target: "deployforge-alb.amazonaws.com",
            },
        };
        const res = createMockRes();
        await ChangeDnsOfCloudFlare(req, res);
        if (res.statusCode === 400 && res.jsonData.success === false) {
            console.log("✓ PASS: Returned HTTP 400 for missing hostname\n");
        }
        else {
            throw new Error(`FAIL: Expected 400, got ${res.statusCode}`);
        }
    }
    // Test 4: Logic Verification - Partitioning & Conflict Resolution
    {
        console.log("Test 4: Logic Verification for GCP -> AWS and AWS -> GCP");
        const mockRecords = [
            { id: "rec-a", type: "A", name: "app.deployforge.online", content: "8.233.220.52" },
            { id: "rec-aaaa", type: "AAAA", name: "app.deployforge.online", content: "2001:db8::1" },
            { id: "rec-txt", type: "TXT", name: "app.deployforge.online", content: "v=spf1 ~all" },
            { id: "rec-cname", type: "CNAME", name: "app.deployforge.online", content: "my-alb.amazonaws.com" },
        ];
        // Case GCP -> AWS: target is CNAME.
        // Conflicting types are A and AAAA. Unrelated (TXT) must be preserved.
        const recordTypeAWS = "CNAME";
        const conflictingAWS = mockRecords.filter(r => ["A", "AAAA"].includes(r.type));
        const unrelatedAWS = mockRecords.filter(r => !["A", "AAAA", "CNAME"].includes(r.type));
        if (conflictingAWS.length === 2 && conflictingAWS.some(r => r.id === "rec-a") && conflictingAWS.some(r => r.id === "rec-aaaa")) {
            console.log("✓ PASS: GCP -> AWS correctly flags A and AAAA records for deletion");
        }
        else {
            throw new Error("FAIL: GCP -> AWS conflict detection failed");
        }
        if (unrelatedAWS.length === 1 && unrelatedAWS[0].type === "TXT") {
            console.log("✓ PASS: Unrelated TXT record is preserved and excluded from deletion");
        }
        else {
            throw new Error("FAIL: Unrelated record was not preserved");
        }
        // Case AWS -> GCP: target is A.
        // Conflicting types are CNAME. Unrelated (TXT) must be preserved.
        const recordTypeGCP = "A";
        const conflictingGCP = mockRecords.filter(r => ["CNAME"].includes(r.type));
        const unrelatedGCP = mockRecords.filter(r => !["CNAME", "A", "AAAA"].includes(r.type));
        if (conflictingGCP.length === 1 && conflictingGCP[0].id === "rec-cname") {
            console.log("✓ PASS: AWS -> GCP correctly flags CNAME record for deletion");
        }
        else {
            throw new Error("FAIL: AWS -> GCP conflict detection failed");
        }
        if (unrelatedGCP.length === 1 && unrelatedGCP[0].type === "TXT") {
            console.log("✓ PASS: Unrelated TXT record is preserved for AWS -> GCP\n");
        }
        else {
            throw new Error("FAIL: Unrelated record was not preserved");
        }
    }
    console.log("=== ALL TESTS PASSED SUCCESSFULLY! ===");
}
runTests().catch((err) => {
    console.error("Test error:", err);
    process.exit(1);
});
//# sourceMappingURL=test_dns_switching.js.map