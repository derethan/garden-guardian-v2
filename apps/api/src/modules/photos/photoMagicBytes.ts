export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface DetectedImageType {
  mimeType: AllowedImageMime;
  extension: 'jpg' | 'png' | 'webp';
}

/**
 * Validates image binary magic bytes so spoofed Content-Type headers are rejected.
 */
export function detectImageMagicBytes(buffer: Buffer): DetectedImageType | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  return null;
}

/**
 * Checks whether a JPEG buffer still contains an EXIF APP1 (0xFFE1 + "Exif\0\0") segment.
 */
export function jpegContainsExif(buffer: Buffer): boolean {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return false;
  let offset = 2;
  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff) break;
    const marker = buffer[offset + 1]!;
    if (marker === 0xda || marker === 0xd9) break; // SOS or EOI
    const segLen = buffer.readUInt16BE(offset + 2);
    if (segLen < 2 || offset + 2 + segLen > buffer.length) break;
    if (marker === 0xe1 && segLen >= 8) {
      const header = buffer.subarray(offset + 4, offset + 10).toString('ascii');
      if (header === 'Exif\0\0') return true;
    }
    offset += 2 + segLen;
  }
  return false;
}
