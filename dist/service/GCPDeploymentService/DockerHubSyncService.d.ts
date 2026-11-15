export declare class DockerHubSyncService {
    /**
     * Checks if a specific tag exists in the Docker Hub repository via the Docker Hub v2 API.
     */
    checkTagExists(repository: string, tag: string): Promise<boolean>;
    /**
     * Ensures that the container image exists on Docker Hub before Cloud Run attempts to pull it.
     * If the image is already on Docker Hub, this is a no-op (verified in ~100ms).
     * If the image is only on AWS ECR Public, it automatically pulls from ECR and pushes to Docker Hub.
     */
    ensureImageOnDockerHub(rawImageUri: string, dockerHubUri: string): Promise<void>;
}
//# sourceMappingURL=DockerHubSyncService.d.ts.map