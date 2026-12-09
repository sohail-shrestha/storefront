export interface UploadOptions {
  contentType: string
  /** Optional metadata to attach to the object */
  metadata?: Record<string, string>
}

/**
 * StorageService interface.
 *
 * Implementations: S3Storage (MinIO/S3Mock in dev, AWS S3 in prod),
 * AzureBlobStorage (Azure Blob Storage).
 *
 * Only storage keys are stored in the database. Public URLs are built from
 * ASSET_BASE_URL so switching clouds or adding a CDN needs no data migration.
 */
export interface StorageService {
  /**
   * Upload a file buffer and return the storage key.
   * The key is what gets stored in the database.
   */
  upload(key: string, data: Buffer, options: UploadOptions): Promise<string>

  /**
   * Delete an object by its storage key.
   */
  delete(key: string): Promise<void>

  /**
   * Build the public URL for a storage key using ASSET_BASE_URL.
   */
  getPublicUrl(key: string): string
}
