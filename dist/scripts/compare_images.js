import { exec } from "child_process";
import { promisify } from "util";
const execAsync = promisify(exec);
async function main() {
    const { stdout: out1 } = await execAsync("docker inspect 20051404/person_project:digital_twin_iot-main-1794750029");
    const { stdout: out2 } = await execAsync("docker inspect 20051404/person_project:digital_twin_iot-main-1794751119");
    const img1 = JSON.parse(out1)[0];
    const img2 = JSON.parse(out2)[0];
    console.log("IMG 1 (1794750029):", {
        Arch: img1.Architecture,
        Os: img1.Os,
        Size: img1.Size,
        RootFS: img1.RootFS.Layers,
        Config: img1.Config.ExposedPorts
    });
    console.log("IMG 2 (1794751119):", {
        Arch: img2.Architecture,
        Os: img2.Os,
        Size: img2.Size,
        RootFS: img2.RootFS.Layers,
        Config: img2.Config.ExposedPorts
    });
}
main();
//# sourceMappingURL=compare_images.js.map