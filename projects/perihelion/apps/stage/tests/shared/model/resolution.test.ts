import { assert, describe, it } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Option, Schema } from 'effect';

import { resolutionSwitches, ResolutionText } from '#src/shared/model/resolution.ts';

/**
 * Decodes a resolution as a command line passes it.
 */
const decode = Schema.decodeOption(ResolutionText);

/**
 * Encodes a resolution as a command line writes it.
 */
const encode = Schema.encodeOption(ResolutionText);

/**
 * The resolution of the larger comparison.
 */
const QHD = {
  height: 1440,
  width: 2560,
};

describe('Resolution', () => {
  it('decodes <width>x<height> into a width and a height, and encodes it back', () => {
    assert.deepStrictEqual(decode('2560x1440'), Option.some(QHD));
    assert.deepStrictEqual(encode(QHD), Option.some('2560x1440'));
  });

  it.each([
    {
      text: '2560',
    },
    {
      text: '2560x',
    },
    {
      text: 'x1440',
    },
    {
      text: '2560x0',
    },
    {
      text: '2560x14.5',
    },
    {
      text: 'wide x high',
    },
    {
      text: '-1920x1080',
    },
  ])('refuses $text', ({ text }) => {
    assertNone(decode(text));
  });

  it("writes a resolution as the engine's -ResX and -ResY switches", () => {
    assert.deepStrictEqual(resolutionSwitches(QHD), ['-ResX=2560', '-ResY=1440']);
  });
});
