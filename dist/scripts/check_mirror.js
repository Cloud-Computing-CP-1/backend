import axios from "axios";
async function checkMirror(tag) {
    try {
        const url = `https://mirror.gcr.io/v2/20051404/person_project/manifests/${tag}`;
        const res = await axios.get(url, {
            headers: {
                "Accept": "application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.manifest.v1+json"
            }
        });
        console.log(`mirror.gcr.io for ${tag}:`, res.status);
    }
    catch (e) {
        console.log(`mirror.gcr.io for ${tag}:`, e.response?.status, e.response?.data || e.message);
    }
}
async function main() {
    await checkMirror("person_project-main-1794737776");
    await checkMirror("digital_twin_iot-main-1794751119");
}
main();
//# sourceMappingURL=check_mirror.js.map