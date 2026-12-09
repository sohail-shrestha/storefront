import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import type { StorageService, UploadOptions } from './types.js'

export class S3Storage implements StorageService {
  private client: S3Client
  private bucket: string
  private assetBaseUrl: string

  constructor() {
    this.bucket = process.env['S3_BUCKET'] ?? 'storefront'
    this.assetBaseUrl = (
      process.env['ASSET_BASE_URL'] ?? 'http://localhost:9090/storefront'
    ).replace(/\/$/, '')

    // Build config conditionally to satisfy exactOptionalPropertyTypes
    const endpoint = process.env['S3_ENDPOINT']
    const accessKeyId = process.env['S3_ACCESS_KEY_ID']
    const secretAccessKey = process.env['S3_SECRET_ACCESS_KEY'] ?? ''
    const forcePathStyle = process.env['S3_FORCE_PATH_STYLE'] !== 'false'

    this.client = new S3Client({
      region: process.env['S3_REGION'] ?? 'us-east-1',
      ...(endpoint ? { endpoint } : {}),
      forcePathStyle,
      ...(accessKeyId ? { credentials: { accessKeyId, secretAccessKey } } : {}),
    })
  }

  async upload(key: string, data: Buffer, options: UploadOptions): Promise<string> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: options.contentType,
        ...(options.metadata ? { Metadata: options.metadata } : {}),
      }),
    )
    return key
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    )
  }

  getPublicUrl(key: string): string {
    return `${this.assetBaseUrl}/${key}`
  }
}
