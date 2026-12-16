export interface ProcessedPhoto {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  mimeType: 'image/webp' | 'image/jpeg';
}

const MAX_DIMENSION = 1600;
const QUALITY = 0.82;

/**
 * Strips EXIF APP1 (0xFFE1) and COM (0xFFFE) metadata segments from a JPEG byte array.
 * Used both as a deterministic binary safety utility and in automated EXIF-stripping tests.
 */
export function stripJpegMetadataSegments(input: Uint8Array): Uint8Array {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) {
    return input;
  }

  const chunks: Uint8Array[] = [input.subarray(0, 2)]; // SOI
  let offset = 2;

  while (offset + 2 <= input.length) {
    if (input[offset] !== 0xff) {
      chunks.push(input.subarray(offset));
      break;
    }

    const marker = input[offset + 1]!;
    // Start of Scan (0xDA) or End of Image (0xD9): copy remainder verbatim
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(input.subarray(offset));
      break;
    }

    if (offset + 4 > input.length) {
      chunks.push(input.subarray(offset));
      break;
    }

    const segLen = (input[offset + 2]! << 8) | input[offset + 3]!;
    const segEnd = offset + 2 + segLen;
    if (segLen < 2 || segEnd > input.length) {
      chunks.push(input.subarray(offset));
      break;
    }

    // Drop APP1 (EXIF/XMP/GPS = 0xE1), APP2-APP15 (0xE2..0xEF), and COM (0xFE)
    const isMetadataSegment = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadataSegment) {
      chunks.push(input.subarray(offset, segEnd));
    }

    offset = segEnd;
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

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
      const isHeic =
        /\.heic$|\.heif$/i.test(file.name) ||
        file.type === 'image/heic' ||
        file.type === 'image/heif';
      reject(
        new Error(
          isHeic
            ? 'This browser cannot decode raw HEIC/HEIF photos. Please convert to JPEG/PNG or capture directly from your phone camera.'
            : 'Could not decode image file. Please choose a JPEG, PNG, or WebP photo.',
        ),
      );
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Resizes an image to <= 1600px longest side and re-encodes via <canvas>,
 * which inherently strips all EXIF, GPS, and camera serial metadata before upload.
 */
export async function processPhotoForUpload(file: File): Promise<ProcessedPhoto> {
  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const scale = Math.min(1, MAX_DIMENSION / Math.max(srcW, srcH, 1));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for EXIF stripping');
  }
  ctx.drawImage(img, 0, 0, width, height);

  let blob = await canvasToBlob(canvas, 'image/webp', QUALITY);
  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  let ext = 'webp';

  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', QUALITY);
    mimeType = 'image/jpeg';
    ext = 'jpg';
  }

  if (!blob) {
    throw new Error('Failed to compress photo for upload');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'plant-photo';
  return {
    blob,
    filename: `${baseName}.${ext}`,
    width,
    height,
    mimeType,
  };
}
