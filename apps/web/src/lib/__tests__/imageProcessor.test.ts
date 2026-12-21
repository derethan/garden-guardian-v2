import { describe, expect, it } from 'vitest';
import { detectImageFormat, stripJpegMetadataSegments } from '../imageProcessor';

describe('detectImageFormat', () => {
  it('detects JPEG, PNG, WebP, HEIC, AVIF, and unknown formats from magic bytes', () => {
    expect(detectImageFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe1]))).toBe('jpeg');
    expect(
      detectImageFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe('png');
    expect(
      detectImageFormat(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe('webp');
    expect(
      detectImageFormat(
        new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]),
      ),
    ).toBe('heic');
    expect(
      detectImageFormat(
        new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]),
      ),
    ).toBe('avif');
    expect(detectImageFormat(new Uint8Array([0x01, 0x02, 0x03]))).toBe('unknown');
  });
});

describe('EXIF metadata stripping', () => {
  it('removes EXIF/GPS APP1 and COM segments from JPEG bytes while keeping SOI/EOI intact', () => {
    const exifPayload = new TextEncoder().encode('Exif\0\0GPS_LAT_37.7749_LON_-122.4194');
    const app1Len = exifPayload.length + 2;
    const app1Segment = new Uint8Array(2 + app1Len);
    app1Segment[0] = 0xff;
    app1Segment[1] = 0xe1;
    app1Segment[2] = (app1Len >> 8) & 0xff;
    app1Segment[3] = app1Len & 0xff;
    app1Segment.set(exifPayload, 4);

    const comPayload = new TextEncoder().encode('Camera Serial 12345');
    const comLen = comPayload.length + 2;
    const comSegment = new Uint8Array(2 + comLen);
    comSegment[0] = 0xff;
    comSegment[1] = 0xfe;
    comSegment[2] = (comLen >> 8) & 0xff;
    comSegment[3] = comLen & 0xff;
    comSegment.set(comPayload, 4);

    const soi = new Uint8Array([0xff, 0xd8]);
    const eoi = new Uint8Array([0xff, 0xd9]);

    const syntheticJpeg = new Uint8Array(
      soi.length + app1Segment.length + comSegment.length + eoi.length,
    );
    let cursor = 0;
    for (const part of [soi, app1Segment, comSegment, eoi]) {
      syntheticJpeg.set(part, cursor);
      cursor += part.length;
    }

    const beforeAscii = new TextDecoder('latin1').decode(syntheticJpeg);
    expect(beforeAscii).toContain('Exif');
    expect(beforeAscii).toContain('GPS_LAT');

    const stripped = stripJpegMetadataSegments(syntheticJpeg);
    const afterAscii = new TextDecoder('latin1').decode(stripped);

    expect(stripped[0]).toBe(0xff);
    expect(stripped[1]).toBe(0xd8);
    expect(stripped[stripped.length - 2]).toBe(0xff);
    expect(stripped[stripped.length - 1]).toBe(0xd9);
    expect(afterAscii).not.toContain('Exif');
    expect(afterAscii).not.toContain('GPS_LAT');
    expect(afterAscii).not.toContain('Camera Serial');
  });
});
