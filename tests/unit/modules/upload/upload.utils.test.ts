import { expect, it } from 'vitest';
import { isSupportedImage } from '../../../../src/app/modules/upload/upload.utils';

const check = (start: string) => isSupportedImage(Buffer.from(start, 'latin1'));

it.each([
  ['JPEG', '\xff\xd8\xff\xe0'],
  ['PNG', '\x89PNG\r\n\x1a\n'],
  ['GIF', 'GIF89a'],
  ['WebP', 'RIFF\x01\x02\x03\x04WEBP'],
])('accepts %s', (_name, start) => {
  expect(check(start)).toBe(true);
});

it.each([
  ['nothing', ''],
  ['HTML', '<html></html>'],
  ['SVG', '<svg onload="alert(1)">'],
  ['audio in a RIFF file', 'RIFF\x01\x02\x03\x04WAVE'],
])('refuses %s', (_name, start) => {
  expect(check(start)).toBe(false);
});
