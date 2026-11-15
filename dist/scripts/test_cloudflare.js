import dotenv from "dotenv";
dotenv.config();
import axios from "axios";
async function testCloudflare() {
    const zoneId = process.env.CLOUDFLARE_ZONE_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;
    console.log("Zone ID:", zoneId);
    console.log("API Token configured:", !!apiToken);
    try {
        const res = await axios.get(`https://api.cloudflare.com/client/v4/zones/${zoneId}/dns_records`, {
            headers: { Authorization: `Bearer ${apiToken}` },
            params: { per_page: 5 }
        });
        console.log("Cloudflare success! DNS records count:", res.data.result?.length);
        console.log("Records:", res.data.result?.map((r) => ({ name: r.name, type: r.type, content: r.content })));
    }
    catch (e) {
        console.error("Cloudflare test error:", e.response?.data || e.message);
    }
}
testCloudflare();
//# sourceMappingURL=test_cloudflare.js.map