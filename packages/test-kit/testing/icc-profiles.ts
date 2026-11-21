import { Array, Bytes, Number } from 'effect';

import { int32, uint16, uint32 } from '#testing/big-endian.ts';

/**
 * Size of the fixed ICC profile header.
 */
const HEADER_BYTES = 128;

/**
 * One tag of a profile: its four-letter signature and its encoded data.
 */
interface ProfileTag {
  readonly data: Uint8Array;
  readonly signature: string;
}

/**
 * Options of a generated profile: the gamma of its tone curves and how many filler bytes a private tag adds, which
 * lets a test exceed the payload of one JPEG APP2 segment.
 */
interface ProfileOptions {
  readonly filler?: number;
  readonly gamma?: number;
}

/**
 * ASCII bytes of a four-letter ICC signature.
 */
const signature = (text: string) => {
  return new TextEncoder().encode(text);
};

/**
 * One CIE tristimulus value: its X, Y and Z components.
 */
type Tristimulus = readonly [number, number, number];

/**
 * The D50 white point every profile connection space uses.
 */
const D50: Tristimulus = [0.9642, 1, 0.8249];

/**
 * An `XYZType` tag of one tristimulus value, as s15Fixed16 numbers.
 */
const xyzTag = (tristimulus: Tristimulus) => {
  const values = Array.map(tristimulus, (value) => {
    return int32(Math.round(value * 65_536));
  });

  return Bytes.concat([signature('XYZ '), uint32(0), ...values]);
};

/**
 * A `curveType` tag of a pure gamma curve, as a u8Fixed8 number padded to four bytes.
 */
const gammaTag = (gamma: number) => {
  return Bytes.concat([signature('curv'), uint32(0), uint32(1), uint16(Math.round(gamma * 256)), uint16(0)]);
};

/**
 * The colorant tags of a display profile with sRGB primaries adapted to D50.
 */
const COLORANT_TAGS: readonly ProfileTag[] = [
  {
    data: xyzTag(D50),
    signature: 'wtpt',
  },
  {
    data: xyzTag([0.4361, 0.2225, 0.0139]),
    signature: 'rXYZ',
  },
  {
    data: xyzTag([0.3851, 0.7169, 0.0971]),
    signature: 'gXYZ',
  },
  {
    data: xyzTag([0.1431, 0.0606, 0.7141]),
    signature: 'bXYZ',
  },
];

/**
 * The tone curve tags of a profile with one gamma for every channel.
 */
const curveTags = (gamma: number): readonly ProfileTag[] => {
  return Array.map(['rTRC', 'gTRC', 'bTRC'], (name) => {
    return {
      data: gammaTag(gamma),
      signature: name,
    };
  });
};

/**
 * A private `dataType` tag of the given number of filler bytes, or none.
 */
const fillerTags = (filler: number): readonly ProfileTag[] => {
  if (filler === 0) {
    return [];
  }

  const bytes = Uint8Array.from(
    Array.makeBy(filler, (index) => {
      return index % 251;
    }),
  );

  return [
    {
      data: Bytes.concat([signature('data'), uint32(0), uint32(1), bytes]),
      signature: 'zfil',
    },
  ];
};

/**
 * The tags of a display profile: colorants, tone curves and the optional filler.
 */
const displayTags = ({ filler = 0, gamma = 2.2 }: ProfileOptions): readonly ProfileTag[] => {
  return [...COLORANT_TAGS, ...curveTags(gamma), ...fillerTags(filler)];
};

/**
 * The fixed header of an RGB display profile of the given total size.
 */
const profileHeader = (size: number) => {
  return Bytes.concat([
    uint32(size),
    new Uint8Array(4),
    uint32(0x02_10_00_00),
    signature('mntr'),
    signature('RGB '),
    signature('XYZ '),
    new Uint8Array(12),
    signature('acsp'),
    new Uint8Array(28),
    xyzTag(D50).subarray(8),
    new Uint8Array(HEADER_BYTES - 80),
  ]);
};

/**
 * A complete, valid ICC v2 RGB display profile. Every tag is padded to four bytes, as the specification requires.
 */
export const iccProfile = (options: ProfileOptions = {}) => {
  const tags = displayTags(options);

  const padded = Array.map(tags, ({ data }) => {
    return Bytes.concat([data, new Uint8Array((4 - (data.length % 4)) % 4)]);
  });

  const tableBytes = 4 + tags.length * 12;

  const offsets = Array.scan(padded, HEADER_BYTES + tableBytes, (offset, data) => {
    return offset + data.length;
  });

  const table = Array.map(Array.zip(tags, offsets), ([tag, offset]) => {
    return Bytes.concat([signature(tag.signature), uint32(offset), uint32(tag.data.length)]);
  });

  const size = Number.sumAll([
    HEADER_BYTES,
    tableBytes,
    ...Array.map(padded, (data) => {
      return data.length;
    }),
  ]);

  return Bytes.concat([profileHeader(size), uint32(tags.length), ...table, ...padded]);
};
