const MAX_DIMENSION_PX = 1600;
const WEBP_QUALITY = 0.82;

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unable to decode image for compression."));
    };
    img.src = objectUrl;
  });
}

function encodeCanvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/webp", quality);
  });
}

/**
 * Resizes images to max width 1600px and compresses them to WebP (quality 0.82)
 * using Canvas/OffscreenCanvas, falling back gracefully to the original file if
 * WebP encoding is unsupported.
 */
export async function compressImageToWebp(
  file: File,
  options?: { maxDimensionPx?: number; quality?: number },
): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/avif") {
    return file;
  }

  const maxDim = options?.maxDimensionPx ?? MAX_DIMENSION_PX;
  const quality = options?.quality ?? WEBP_QUALITY;

  try {
    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawSource: CanvasImageSource;
    let cleanupBitmap: (() => void) | null = null;

    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(file);
      sourceWidth = bitmap.width;
      sourceHeight = bitmap.height;
      drawSource = bitmap;
      cleanupBitmap = () => bitmap.close();
    } else {
      const img = await loadImageElement(file);
      sourceWidth = img.naturalWidth;
      sourceHeight = img.naturalHeight;
      drawSource = img;
    }

    if (!sourceWidth || !sourceHeight) {
      cleanupBitmap?.();
      return file;
    }

    const largestDim = Math.max(sourceWidth, sourceHeight);
    const scale = largestDim > maxDim ? maxDim / largestDim : 1;
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

    let webpBlob: Blob | null = null;

    if (typeof OffscreenCanvas !== "undefined") {
      const offscreen = new OffscreenCanvas(targetWidth, targetHeight);
      const ctx = offscreen.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);
        if (typeof offscreen.convertToBlob === "function") {
          webpBlob = await offscreen.convertToBlob({ type: "image/webp", quality });
        }
      }
    }

    if (!webpBlob && typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);
        webpBlob = await encodeCanvasToWebp(canvas, quality);
      }
    }

    cleanupBitmap?.();

    if (!webpBlob || webpBlob.type !== "image/webp") {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([webpBlob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
