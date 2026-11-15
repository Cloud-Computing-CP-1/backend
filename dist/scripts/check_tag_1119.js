import axios from "axios";
async function main() {
    const url = "https://hub.docker.com/v2/repositories/20051404/person_project/tags/digital_twin_iot-main-1794751119";
    const res = await axios.get(url);
    console.log("Last pushed:", res.data.last_pushed);
    console.log("Last updated:", res.data.last_updated);
    console.log("Digest:", res.data.digest);
}
main();
//# sourceMappingURL=check_tag_1119.js.map