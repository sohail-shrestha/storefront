import { BlobServiceClient } from '@azure/storage-blob'
import type { StorageService, UploadOptions } from './types.js'

/**
 * Azure Blob Storage implementation.
 * Selected when STORAGE_DRIVER=azure.
 */
export class AzureBlobStorage implements StorageService {
  private client: BlobServiceClient
  private container: string
  private assetBaseUrl: string

  constructor() {
    const connectionString = process.env['AZURE_STORAGE_CONNECTION_STRING']
    if (!connectionString) {
      throw new Error('AZURE_STORAGE_CONNECTION_STRING is required when STORAGE_DRIVER=azure')
    }
    this.container = process.env['AZURE_STORAGE_CONTAINER'] ?? 'storefront'
    this.assetBaseUrl = (process.env['ASSET_BASE_URL'] ?? '').replace(/\/$/, '')
    this.client = BlobServiceClient.fromConnectionString(connectionString)
  }

  async upload(key: string, data: Buffer, options: UploadOptions): Promise<string> {
    const containerClient = this.client.getContainerClient(this.container)
    const blockBlobClient = containerClient.getBlockBlobClient(key)
    await blockBlobClient.uploadData(data, {
      blobHTTPHeaders: { blobContentType: options.contentType },
      ...(options.metadata ? { metadata: options.metadata } : {}),
    })
    return key
  }

  async delete(key: string): Promise<void> {
    const containerClient = this.client.getContainerClient(this.container)
    await containerClient.deleteBlob(key)
  }

  getPublicUrl(key: string): string {
    return `${this.assetBaseUrl}/${key}`
  }
}
