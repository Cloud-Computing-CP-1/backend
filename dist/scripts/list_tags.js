import axios from "axios";
async function main() {
    try {
        const res = await axios.get("https://hub.docker.com/v2/repositories/20051404/person_project/tags/?page_size=20");
        console.log("Tags:", res.data.results.map((r) => ({ name: r.name, size: r.full_size, updated: r.last_updated })));
    }
    catch (e) {
        console.error("Tags check failed:", e.response?.status);
    }
}
main();
//# sourceMappingURL=list_tags.js.map