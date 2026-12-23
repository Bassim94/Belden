/**
 * Thin storage abstraction so AttachmentsService never talks to a filesystem or S3 SDK
 * directly. Today's only implementation (LocalDiskStorageService, below) writes under a local
 * directory — good enough for dev/CI, and all this sandbox can verify without a running
 * Docker/MinIO. `infrastructure/docker/docker-compose.yml` already provisions a MinIO
 * container for local dev; swapping in an S3StorageService (using fileKey as the object key)
 * is the only change needed to move to it — nothing in AttachmentsService changes.
 */
export abstract class StorageService {
  abstract save(key: string, data: Buffer): Promise<void>;
  abstract read(key: string): Promise<Buffer>;
  abstract delete(key: string): Promise<void>;
}
