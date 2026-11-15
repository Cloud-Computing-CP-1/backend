import axios from "axios";
async function main() {
    const url = "https://hub.docker.com/v2/repositories/20051404/person_project/tags/digital_twin_iot-main-1794750029";
    try {
        const res = await axios.get(url);
        console.log("Status:", res.status);
        console.log("Data:", JSON.stringify(res.data, null, 2));
    }
    catch (e) {
        console.log("Error status:", e.response?.status);
        console.log("Error data:", e.response?.data);
    }
}
main();
//# sourceMappingURL=debug_tag.js.map