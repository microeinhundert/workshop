import { deflateSync } from 'node:zlib';

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const content = Buffer.concat([Buffer.from(type), data]);
  const header = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(content));
  return Buffer.concat([header, content, checksum]);
}

/** Real PNG bytes with controlled dimensions, color and compressed size. */
export function png({
  width = 512,
  height = 384,
  color = 96,
  compression = 6,
  alpha,
} = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = alpha === undefined ? 2 : 6;
  const channels = alpha === undefined ? 3 : 4;
  const rows = Buffer.alloc((width * channels + 1) * height, color);
  for (let y = 0; y < height; y++) {
    rows[y * (width * channels + 1)] = 0;
    if (alpha !== undefined)
      for (let x = 0; x < width; x++)
        rows[y * (width * channels + 1) + 1 + x * channels + 3] = alpha;
  }
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(rows, { level: compression })),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}

export const imageFile = (role = 'scene') => ({
  file_id: `file-${role}`,
  download_url: `https://files.oaiusercontent.com/${role}.png?signature=test-private`,
});

export const layout = () => [
  {
    id: 'person_1',
    from: 'ref_image_1',
    src_bbox: [50, 100, 950, 900],
    tgt_bbox: [100, 300, 900, 700],
    desc: 'The reference person wearing a blue jacket',
  },
  {
    id: 'hair_1',
    from: null,
    src_bbox: null,
    tgt_bbox: [150, 330, 850, 680],
    desc: 'Hair hanging to the knees behind the shoulders',
  },
];

export const caption =
  'Edit image 1 by replacing the person with the person from image 2.';
