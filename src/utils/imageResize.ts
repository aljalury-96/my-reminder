import { VALIDATION_LIMITS } from '../types';

const MAX_DATA_URL_LENGTH = VALIDATION_LIMITS.PHOTO_URL_MAX - 2048;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File gambar tidak dapat dibaca. Gunakan JPG, PNG, atau WebP.'));
    };
    img.src = objectUrl;
  });
}

function drawCroppedSquare(
  img: HTMLImageElement,
  size: number,
  fillBackground?: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  if (fillBackground) {
    ctx.fillStyle = fillBackground;
    ctx.fillRect(0, 0, size, size);
  }

  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, ((img.naturalWidth || img.width) - side) / 2);
  const sy = Math.max(0, ((img.naturalHeight || img.height) - side) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
  return canvas;
}

/**
 * Converts an uploaded image file into a compact square data URL
 * strictly bounded below VALIDATION_LIMITS.PHOTO_URL_MAX.
 */
export async function resizeAvatarImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar (JPG, PNG, WebP, atau SVG).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran file gambar terlalu besar (maksimal 10 MB).');
  }

  const img = await loadImageFromFile(file);

  const sizes = [128, 96, 72];
  const qualities = [0.86, 0.72, 0.56];

  // Try WebP first (supports transparency cleanly & produces tiny payloads)
  for (const size of sizes) {
    const canvas = drawCroppedSquare(img, size);
    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL('image/webp', quality);
      if (dataUrl.startsWith('data:image/webp') && dataUrl.length <= MAX_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
  }

  // Fallback to JPEG with crisp white background for browsers without WebP encoding
  for (const size of sizes) {
    const canvas = drawCroppedSquare(img, size, '#FFFFFF');
    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
  }

  throw new Error('Gambar masih terlalu besar setelah dikompresi. Coba pilih gambar lain.');
}
