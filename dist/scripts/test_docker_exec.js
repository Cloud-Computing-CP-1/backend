import { exec } from "child_process";
import { promisify } from "util";
const execAsync = promisify(exec);
async function testDocker() {
    try {
        const { stdout } = await execAsync("docker --version");
        console.log("Docker version:", stdout.trim());
    }
    catch (err) {
        console.error("Docker exec failed:", err.message);
    }
}
testDocker();
//# sourceMappingURL=test_docker_exec.js.map