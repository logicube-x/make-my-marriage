import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const { validateAndSanitizeImage } = await import('./image-processor.ts');

function makeJpegWithExif(gpsText = 'GPS-LAT-23.0225') {
  const soi = Buffer.from([0xff, 0xd8]);
  // APP1 EXIF segment containing fake GPS string.
  const exifPayload = Buffer.from(`Exif\0\0${gpsText}`, 'ascii');
  const app1 = Buffer.alloc(4 + exifPayload.length);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1.writeUInt16BE(2 + exifPayload.length, 2);
  exifPayload.copy(app1, 4);
  // COM comment segment.
  const comment = Buffer.from('camera-secret', 'ascii');
  const com = Buffer.alloc(4 + comment.length);
  com[0] = 0xff;
  com[1] = 0xfe;
  com.writeUInt16BE(2 + comment.length, 2);
  comment.copy(com, 4);
  // SOF0 header: 120x80 RGB.
  const sof0 = Buffer.from([
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x50, 0x00, 0x78, 0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x00,
    0x03, 0x11, 0x00,
  ]);
  // Minimal SOS + EOI.
  const sos = Buffer.from([
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x00, 0xff, 0xd9,
  ]);
  return Buffer.concat([soi, app1, com, sof0, sos]);
}

function pngChunk(type, data) {
  const buf = Buffer.alloc(12 + data.length);
  buf.writeUInt32BE(data.length, 0);
  buf.write(type, 4, 'ascii');
  data.copy(buf, 8);
  return buf;
}

function makePngWithMetadata() {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(64, 0);
  ihdr.writeUInt32BE(48, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const exif = Buffer.from('GPS-PNG-SECRET', 'ascii');
  const text = Buffer.from('Author\0LocationData', 'ascii');
  const idat = Buffer.from([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('eXIf', exif),
    pngChunk('tEXt', text),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function makeWebpWithExif() {
  // VP8X chunk (10 bytes): flags with EXIF bit (0x08), 32x24 pixels.
  const vp8xData = Buffer.alloc(10);
  vp8xData[0] = 0x0c; // EXIF + XMP flags
  vp8xData.writeUIntLE(31, 4, 3); // width - 1
  vp8xData.writeUIntLE(23, 7, 3); // height - 1
  const vp8x = Buffer.concat([Buffer.from('VP8X', 'ascii'), Buffer.alloc(4), vp8xData]);
  vp8x.writeUInt32LE(vp8xData.length, 4);

  const exifData = Buffer.from('GPS-WEBP-LOC', 'ascii');
  const exif = Buffer.concat([Buffer.from('EXIF', 'ascii'), Buffer.alloc(4), exifData]);
  exif.writeUInt32LE(exifData.length, 4);

  const body = Buffer.concat([vp8x, exif]);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(body.length + 4, 4);
  riff.write('WEBP', 8, 'ascii');
  return Buffer.concat([riff, body]);
}

test('sanitizes JPEG EXIF/GPS and COM segments while keeping verified dimensions', () => {
  const raw = makeJpegWithExif('GPS-LAT-23.0225');
  const result = validateAndSanitizeImage(raw, 'image/jpeg');
  assert.equal(result.ok, true);
  assert.equal(result.data.mediaType, 'image/jpeg');
  assert.equal(result.data.width, 120);
  assert.equal(result.data.height, 80);
  assert.equal(result.data.strippedMetadata, true);
  assert.equal(result.data.cleanBuffer.includes(Buffer.from('GPS-LAT-23.0225')), false);
  assert.equal(result.data.cleanBuffer.includes(Buffer.from('camera-secret')), false);
});

test('sanitizes PNG eXIf and tEXt metadata chunks', () => {
  const result = validateAndSanitizeImage(makePngWithMetadata(), 'image/png');
  assert.equal(result.ok, true);
  assert.equal(result.data.width, 64);
  assert.equal(result.data.height, 48);
  assert.equal(result.data.strippedMetadata, true);
  assert.equal(result.data.cleanBuffer.includes(Buffer.from('GPS-PNG-SECRET')), false);
  assert.equal(result.data.cleanBuffer.includes(Buffer.from('LocationData')), false);
});

test('sanitizes WebP EXIF chunk and clears VP8X EXIF/XMP flags', () => {
  const result = validateAndSanitizeImage(makeWebpWithExif(), 'image/webp');
  assert.equal(result.ok, true);
  assert.equal(result.data.width, 32);
  assert.equal(result.data.height, 24);
  assert.equal(result.data.strippedMetadata, true);
  assert.equal(result.data.cleanBuffer.includes(Buffer.from('GPS-WEBP-LOC')), false);
  assert.equal(result.data.cleanBuffer.includes(Buffer.from('EXIF')), false);
});

test('rejects disguised files, mismatched MIME type, empty buffer and oversized images', () => {
  assert.equal(validateAndSanitizeImage(Buffer.alloc(0)).code, 'EMPTY_FILE');
  assert.equal(
    validateAndSanitizeImage(Buffer.from('<script>alert(1)</script>')).code,
    'UNSUPPORTED_TYPE',
  );
  assert.equal(validateAndSanitizeImage(makeJpegWithExif(), 'image/png').code, 'UNSUPPORTED_TYPE');
  assert.equal(validateAndSanitizeImage(Buffer.alloc(10 * 1024 * 1024 + 1)).code, 'FILE_TOO_LARGE');
  assert.equal(
    validateAndSanitizeImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]))
      .code,
    'CORRUPT_IMAGE',
  );
});
