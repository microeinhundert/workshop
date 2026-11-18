import { deflateSync } from 'node:zlib';

import type { LayoutRow, NativeFile } from '@/shared/model/types';

interface PngOptions {
  alpha?: number;
  color?: number;
  compression?: number;
  height?: number;
  width?: number;
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

function crc32(bytes: Uint8Array): number {
  let crc = 0xff_ff_ff_ff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xed_b8_83_20 & -(crc & 1));
    }
  }
  return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const content = Buffer.concat([Buffer.from(type), data]);
  const header = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(content));
  return Buffer.concat([header, content, checksum]);
}

/** Real PNG bytes with controlled dimensions, color and compressed size. */
export function png({ alpha, color = 96, compression = 6, height = 384, width = 512 }: PngOptions = {}): Uint8Array<ArrayBuffer> {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = alpha === undefined ? 2 : 6;
  const channels = alpha === undefined ? 3 : 4;
  const stride = width * channels + 1;
  const rows = Buffer.alloc(stride * height, color);
  for (let y = 0; y < height; y++) {
    rows[y * stride] = 0;
    if (alpha !== undefined) {
      for (let x = 0; x < width; x++) {
        rows[y * stride + 1 + x * channels + 3] = alpha;
      }
    }
  }
  return new Uint8Array(Buffer.concat([Buffer.from(PNG_SIGNATURE), chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: compression })), chunk('IEND', Buffer.alloc(0))]));
}

/** Native chat attachment pointing at the fixture image for one role. */
export function imageFile(role = 'scene'): Required<Pick<NativeFile, 'download_url' | 'file_id'>> {
  return {
    download_url: `https://files.oaiusercontent.com/${role}.png?signature=test-private`,
    file_id: `file-${role}`,
  };
}

/** Valid replacement layout for the default scene and person references. */
export function layout(): LayoutRow[] {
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
}

export const caption = 'Edit image 1 by replacing the person with the person from image 2.';
