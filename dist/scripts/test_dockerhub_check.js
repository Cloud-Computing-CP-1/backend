import axios from "axios";
async function checkTag(repo, tag) {
    const url = `https://hub.docker.com/v2/repositories/${repo}/tags/${tag}`;
    try {
        const res = await axios.get(url);
        console.log(`Tag ${repo}:${tag} exists on Docker Hub! Status:`, res.status);
        return true;
    }
    catch (err) {
        if (err.response?.status === 404) {
            console.log(`Tag ${repo}:${tag} does NOT exist on Docker Hub (404).`);
            return false;
        }
        console.error("Error checking Docker Hub:", err.message);
        return false;
    }
}
async function main() {
    await checkTag("20051404/person_project", "digital_twin_iot-main-1794746213");
    await checkTag("20051404/person_project", "non-existent-tag-999999");
}
main();
//# sourceMappingURL=test_dockerhub_check.js.map