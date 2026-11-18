import { crc32, deflateSync } from 'node:zlib';

import type { LayoutRow, NativeFile } from '@/shared/model/types';

/**
 * Pixel and encoding parameters of a generated PNG.
 */
interface PngOptions {
  alpha?: number;
  color?: number;
  compression?: number;
  height?: number;
  width?: number;
}

/**
 * Caption that matches the default scene and person references.
 */
export const CAPTION = 'Edit image 1 by replacing the person with the person from image 2.';

/**
 * Bytes every PNG file starts with.
 */
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/**
 * Encodes one PNG chunk with its length prefix and CRC suffix.
 */
const chunk = (type: string, data: Buffer): Buffer => {
  const content = Buffer.concat([Buffer.from(type), data]);
  const header = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(content));

  return Buffer.concat([header, content, checksum]);
};

/**
 * IHDR payload for an 8-bit RGB or RGBA image.
 */
const imageHeader = (width: number, height: number, hasAlpha: boolean): Buffer => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = hasAlpha ? 6 : 2;

  return header;
};

/**
 * Unfiltered scanlines of a single-color image, with an optional uniform alpha channel.
 */
const scanlines = ({ alpha, color, height, width }: Pick<PngOptions, 'alpha'> & Required<Omit<PngOptions, 'alpha' | 'compression'>>): Buffer => {
  const channels = alpha === undefined ? 3 : 4;
  const stride = width * channels + 1;
  const rows = Buffer.alloc(stride * height, color);

  for (let row = 0; row < height; row++) {
    rows[row * stride] = 0;

    if (alpha === undefined) {
      continue;
    }

    for (let column = 0; column < width; column++) {
      rows[row * stride + 1 + column * channels + 3] = alpha;
    }
  }

  return rows;
};

/**
 * Real PNG bytes with controlled dimensions, color and compressed size.
 */
export const png = ({ alpha, color = 96, compression = 6, height = 384, width = 512 }: PngOptions = {}): Uint8Array<ArrayBuffer> => {
  const rows = scanlines({ alpha, color, height, width });

  return new Uint8Array(
    Buffer.concat([Buffer.from(PNG_SIGNATURE), chunk('IHDR', imageHeader(width, height, alpha !== undefined)), chunk('IDAT', deflateSync(rows, { level: compression })), chunk('IEND', Buffer.alloc(0))]),
  );
};

/**
 * Native chat attachment pointing at the fixture image for one role.
 */
export const imageFile = (role = 'scene'): Required<Pick<NativeFile, 'download_url' | 'file_id'>> => {
  return {
    download_url: `https://files.oaiusercontent.com/${role}.png?signature=test-private`,
    file_id: `file-${role}`,
  };
};

/**
 * Valid replacement layout for the default scene and person references.
 */
export const layout = (): LayoutRow[] => {
  return [
    {
      desc: 'The reference person wearing a blue jacket',
      from: 'ref_image_1',
      id: 'person_1',
      src_bbox: [50, 100, 950, 900],
      tgt_bbox: [100, 300, 900, 700],
    },
    {
      desc: 'Hair hanging to the knees behind the shoulders',
      from: null,
      id: 'hair_1',
      src_bbox: null,
      tgt_bbox: [150, 330, 850, 680],
    },
  ];
};
