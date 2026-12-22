export interface ImageOptimizeOptions {
  maxDimension: number;
  quality: number;
}

const RASTER_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);

/**
 * Automatically resizes and converts raster images (PNG, JPEG, WebP) to lightweight WebP
 * in the browser before upload so pages load rapidly from GitHub Releases.
 * Preserves SVG/GIF untouched and safely falls back to the original file if conversion fails
 * or produces a larger output.
 */
export async function optimizeImageToWebP(
  file: File,
  options: ImageOptimizeOptions
): Promise<File> {
  const mime = (file.type || '').toLowerCase();
  if (!RASTER_TYPES.has(mime)) {
    return file;
  }

  // Skip tiny files already under 25 KB in WebP format
  if (mime === 'image/webp' && file.size <= 25 * 1024) {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl;
      });

      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) return file;

      const scale = Math.min(1, options.maxDimension / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/webp', options.quality);
      });

      if (!blob || blob.type !== 'image/webp' || blob.size <= 0) {
        return file;
      }

      // Keep original only if it was already smaller AND didn't need resizing
      if (scale === 1 && blob.size >= file.size) {
        return file;
      }

      const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
      const safeName = `${baseName}.webp`;
      return new File([blob], safeName, {
        type: 'image/webp',
        lastModified: Date.now(),
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}
