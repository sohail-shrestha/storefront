export type { StorageService, UploadOptions } from './types.js'
export { S3Storage } from './s3.storage.js'
export { AzureBlobStorage } from './azure.storage.js'

import type { StorageService } from './types.js'
import { S3Storage } from './s3.storage.js'
import { AzureBlobStorage } from './azure.storage.js'

export function createStorageService(): StorageService {
  const driver = process.env['STORAGE_DRIVER'] ?? 's3'
  if (driver === 'azure') {
    return new AzureBlobStorage()
  }
  return new S3Storage()
}
