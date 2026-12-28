'use client';

/**
 * Client-side browser image compression utility.
 * Automatically resizes large images to max dimensions and converts to lightweight WebP.
 */
export async function compressImage(
  file: File,
  maxWidth = 1200,
  maxHeight = 1200,
  quality = 0.85
): Promise<File> {
  // Pass SVGs directly without rasterizing
  if (file.type === 'image/svg+xml') {
    return file;
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        let { width, height } = img;

        if (width > 0 && height > 0) {
          const scale = Math.min(1, maxWidth / width, maxHeight / height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return resolve(file);
        }

        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              return resolve(file);
            }
            const mimeType = blob.type || 'image/webp';
            const ext =
              mimeType === 'image/png'
                ? '.png'
                : mimeType === 'image/jpeg'
                  ? '.jpg'
                  : '.webp';
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
            const newName = `${baseName}${ext}`;
            const compressed = new File([blob], newName, { type: mimeType });
            resolve(compressed);
          },
          'image/webp',
          quality
        );
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
  });
}
