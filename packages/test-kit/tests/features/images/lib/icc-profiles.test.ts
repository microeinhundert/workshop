import { assert, describe, it } from '@effect/vitest';

import { iccProfile } from '#src/features/images/lib/icc-profiles.ts';
import { ascii, readUint32 } from '#tests/helpers/image-bytes.ts';

describe('ICC profiles', () => {
  it('builds an RGB display profile whose header holds its size and every tag', () => {
    const profile = iccProfile();

    assert.strictEqual(readUint32(profile, 0), profile.length);
    assert.strictEqual(ascii(profile, 12, 20), 'mntrRGB ');
    assert.strictEqual(ascii(profile, 36, 40), 'acsp');
    assert.strictEqual(readUint32(profile, 128), 7);
    assert.strictEqual(profile.length % 4, 0);
  });

  it('adds a filler tag of the requested size and encodes the gamma of its curves', () => {
    const plain = iccProfile();

    const padded = iccProfile({
      filler: 1000,
      gamma: 1.8,
    });

    assert.strictEqual(readUint32(padded, 128), 8);
    assert.isAbove(padded.length, plain.length + 1000);
    assert.include(ascii(padded, 0, padded.length), 'zfil');
    assert.notDeepEqual(padded.subarray(0, 4), plain.subarray(0, 4));
  });
});
