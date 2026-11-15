import axios from "axios";
async function main() {
    try {
        const res = await axios.get("https://hub.docker.com/v2/repositories/20051404/person_project/");
        console.log("Repository info:", {
            user: res.data.user,
            name: res.data.name,
            is_private: res.data.is_private,
            visibility: res.data.visibility,
            pull_count: res.data.pull_count
        });
    }
    catch (e) {
        console.error("Repo check failed:", e.response?.status, e.response?.data);
    }
}
main();
//# sourceMappingURL=check_visibility.js.map