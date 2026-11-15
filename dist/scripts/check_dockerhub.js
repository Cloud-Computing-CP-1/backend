import axios from "axios";
async function run() {
    try {
        const res = await axios.get("https://hub.docker.com/v2/repositories/rathodkiran/testenv/tags");
        console.log("rathodkiran/testenv tags:", res.data.results?.map((t) => t.name));
    }
    catch (e) {
        console.log("error:", e.message);
    }
}
run();
//# sourceMappingURL=check_dockerhub.js.map