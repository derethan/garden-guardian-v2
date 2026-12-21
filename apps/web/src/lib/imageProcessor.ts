export interface ProcessedPhoto {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  mimeType: 'image/webp' | 'image/jpeg';
}

const MAX_DIMENSION = 1600;
const QUALITY = 0.82;

export type DetectedImageFormat = 'jpeg' | 'png' | 'webp' | 'gif' | 'heic' | 'avif' | 'unknown';

/**
 * Inspects file magic bytes so Android/iOS camera captures with empty `file.type`
 * or generic filenames are identified reliably.
 */
export function detectImageFormat(bytes: Uint8Array): DetectedImageFormat {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'gif';
  }
  // ISO Base Media File Format (`ftyp` box at offset 4) for HEIC/HEIF/AVIF
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!).toLowerCase();
    if (brand === 'avif' || brand === 'avis') return 'avif';
    if (
      brand === 'heic' ||
      brand === 'heix' ||
      brand === 'hevc' ||
      brand === 'hevx' ||
      brand === 'mif1' ||
      brand === 'msf1'
    ) {
      return 'heic';
    }
  }
  return 'unknown';
}

function mimeForFormat(format: DetectedImageFormat, fallbackType: string): string {
  switch (format) {
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'avif':
      return 'image/avif';
    case 'heic':
      return 'image/heic';
    default:
      return fallbackType || 'image/jpeg';
  }
}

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

function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image element decode failed'));
    img.src = src;
  });
}

async function loadImageViaObjectUrl(blob: Blob): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    return await loadImageFromSrc(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image data URL'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(blob);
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

interface DecodedSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup?: () => void;
}

async function decodeImageBlob(blob: Blob): Promise<DecodedSource> {
  // 1. Prefer createImageBitmap (off-main-thread, handles 12–50MP Pixel camera photos & avoids blob: URLs)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement decoders
    }
  }

  // 2. Fallback: materialized Blob via object URL
  try {
    const img = await loadImageViaObjectUrl(blob);
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
    };
  } catch {
    // Fall through to data URL (avoids blob: URL restrictions on self-signed HTTPS)
  }

  // 3. Fallback: data URL via FileReader
  const dataUrl = await readBlobAsDataUrl(blob);
  const img = await loadImageFromSrc(dataUrl);
  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
  };
}

/**
 * Resizes an image to <= 1600px longest side and re-encodes via <canvas>,
 * which inherently strips all EXIF, GPS, and camera serial metadata before upload.
 */
export async function processPhotoForUpload(file: File): Promise<ProcessedPhoto> {
  // Materialize bytes immediately so Android Chrome camera temp handles cannot be revoked mid-read
  const rawBuffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(rawBuffer);
  if (rawBytes.length === 0) {
    throw new Error('Camera returned an empty photo file. Please try taking the photo again.');
  }

  const detectedFormat = detectImageFormat(rawBytes);
  const inferredMime = mimeForFormat(detectedFormat, file.type);
  const materializedBlob = new Blob([rawBytes], { type: inferredMime });
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'plant-photo';

  let decoded: DecodedSource;
  try {
    decoded = await decodeImageBlob(materializedBlob);
  } catch {
    // Last-resort safety net: if it's a valid JPEG that failed browser decode (e.g. OOM),
    // strip EXIF/GPS binary segments directly so the upload still succeeds safely.
    if (detectedFormat === 'jpeg') {
      const strippedBytes = stripJpegMetadataSegments(rawBytes);
      return {
        blob: new Blob([strippedBytes.buffer as ArrayBuffer], { type: 'image/jpeg' }),
        filename: `${baseName}.jpg`,
        width: 0,
        height: 0,
        mimeType: 'image/jpeg',
      };
    }

    const isHeic =
      detectedFormat === 'heic' ||
      /\.heic$|\.heif$/i.test(file.name) ||
      file.type === 'image/heic' ||
      file.type === 'image/heif';

    throw new Error(
      isHeic
        ? 'This browser cannot decode HEIC/HEIF photos. In your camera settings, disable "Store photos efficiently" (HEIF) or choose a JPEG/PNG/WebP photo.'
        : `Could not decode image (${detectedFormat !== 'unknown' ? detectedFormat.toUpperCase() : file.type || 'unknown format'}). Please try a JPEG, PNG, or WebP photo.`,
    );
  }

  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(decoded.width, decoded.height, 1));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for EXIF stripping');
    }
    ctx.drawImage(decoded.source, 0, 0, width, height);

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

    return {
      blob,
      filename: `${baseName}.${ext}`,
      width,
      height,
      mimeType,
    };
  } finally {
    decoded.cleanup?.();
  }
}
