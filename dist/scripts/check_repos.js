import axios from "axios";
async function main() {
    const repos = [
        "https://hub.docker.com/v2/repositories/20051404/digital_twin_iot/tags/digital_twin_iot-main-1794750029",
        "https://hub.docker.com/v2/repositories/20051404/digital_twin_iot/",
        "https://hub.docker.com/v2/repositories/20051404/person_project/tags/digital_twin_iot-main-1794750029",
        "https://hub.docker.com/v2/repositories/20051404/apps/tags/digital_twin_iot-main-1794750029",
    ];
    for (const url of repos) {
        try {
            const res = await axios.get(url);
            console.log("200 OK:", url);
        }
        catch (e) {
            console.log(`${e.response?.status} Failed:`, url);
        }
    }
}
main();
//# sourceMappingURL=check_repos.js.map