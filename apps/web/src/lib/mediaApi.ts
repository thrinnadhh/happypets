import { compressImageToWebp } from "./imageCompression";

export type MediaFolder =
  | "products"
  | "categories"
  | "banners"
  | "services"
  | "pets"
  | "mascots"
  | "companies";

export interface MediaUploadResponse {
  url: string;
  key: string;
  contentType: string;
  size: number;
}

export async function uploadMediaToR2(
  file: File,
  folder: MediaFolder,
  accessToken: string,
  onProgress?: (value: number) => void,
  compression?: { maxDimensionPx?: number; quality?: number },
): Promise<MediaUploadResponse> {
  onProgress?.(10);
  const preparedFile = await compressImageToWebp(file, compression);
  onProgress?.(35);

  const formData = new FormData();
  formData.append("folder", folder);
  formData.append("file", preparedFile);

  const response = await fetch("/api/media/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: formData,
  });

  onProgress?.(90);
  const payload = (await response.json().catch(() => ({}))) as Partial<MediaUploadResponse> & {
    error?: string;
  };

  if (!response.ok || !payload.url || !payload.key) {
    onProgress?.(0);
    throw new Error(payload.error || `Media upload failed (${response.status}).`);
  }

  onProgress?.(100);
  return {
    url: payload.url,
    key: payload.key,
    contentType: payload.contentType ?? preparedFile.type,
    size: payload.size ?? preparedFile.size,
  };
}

export async function deleteMediaFromR2ByUrl(
  url: string,
  accessToken: string,
): Promise<void> {
  const trimmed = url.trim();
  if (!trimmed || !trimmed.startsWith("http")) {
    return;
  }

  await fetch("/api/media/delete", {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ url: trimmed }),
  }).catch(() => undefined);
}

export async function invalidateCatalogCacheApi(
  accessToken: string,
  options?: {
    productId?: string;
    includeProducts?: boolean;
    includeCategories?: boolean;
    includeBanners?: boolean;
    includePetSpotlights?: boolean;
    includeCompanies?: boolean;
    includePersonalized?: boolean;
    includeCareHub?: boolean;
  },
): Promise<void> {
  await fetch("/api/catalog/invalidate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(options ?? {}),
  }).catch(() => undefined);
}
