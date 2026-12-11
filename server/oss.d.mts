export class OssError extends Error {
  status: number;
  constructor(status: number, message: string);
}

export interface PublicMediaCacheConfig {
  enabled: boolean;
  cdnDomain: string;
  bucketHost: string;
  imageResize: boolean;
  syncedAt: string;
  assets: Record<string, string>;
}

export function createOssMediaService(options?: {
  env?: Record<string, string | undefined>;
  dataDir?: string;
  publicCompanyDir?: string;
  cmsUploadsDir?: string;
}): {
  viewAdminSettings(): Promise<Record<string, unknown>>;
  saveAdminSettings(input: unknown): Promise<Record<string, unknown>>;
  verifyConnectivity(): Promise<{ message: string }>;
  syncAllSiteMedia(): Promise<{
    totalFiles: number;
    uploadedCount: number;
    reusedCount: number;
    totalBytes: number;
    syncedAt: string;
  }>;
  mirrorCmsUpload(fileName: string, mime: string): Promise<string | null>;
  publicMediaConfig(): Promise<PublicMediaCacheConfig>;
};
