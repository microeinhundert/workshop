import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Level } from '@microeinhundert/perihelion-remote-control';
import { Result, Schema } from 'effect';

import { ColourText } from '#src/shared/model/colour-text.ts';

/**
 * Reads a colour as a person types it.
 */
const readColour = Schema.decodeUnknownResult(ColourText);

/**
 * Writes a colour as a person types it.
 */
const writeColour = Schema.encodeResult(ColourText);

describe('Colour text', () => {
  it('reads red, green and blue apart by commas, and writes them back the same way', () => {
    const colour = {
      blue: Level.make(0.05),
      green: Level.make(0.1),
      red: Level.make(1),
    };

    assertSuccess(readColour('1,0.1,0.05'), colour);
    assertSuccess(writeColour(colour), '1,0.1,0.05');
  });

  it('refuses a channel outside 0 to 1, and text of another shape', () => {
    assertFailure(Result.mapError(readColour('2,0,0'), Schema.isSchemaError), true);
    assertFailure(Result.mapError(readColour('red'), Schema.isSchemaError), true);
  });

  it.each([
    {
      text: '1,,0',
    },
    {
      text: '1, ,0',
    },
    {
      text: ' 1,0,0',
    },
    {
      text: '0x1,0,0',
    },
    {
      text: '0b1,0,0',
    },
    {
      text: '1.,0,0',
    },
  ])('refuses "$text", whose channel is no decimal number (which Number() would read as 0 or 1)', ({ text }) => {
    assertFailure(Result.mapError(readColour(text), Schema.isSchemaError), true);
  });

  it('reads a leading plus as the number after it and a leading point as a fraction, +1 as 1 and .5 as 0.5', () => {
    assertSuccess(readColour('+1,.5,0'), {
      blue: Level.make(0),
      green: Level.make(0.5),
      red: Level.make(1),
    });
  });

  it('reads scientific notation as the number it writes, 1e-1 as 0.1, since the template reads it as a decimal number', () => {
    assertSuccess(readColour('1e-1,0,0'), {
      blue: Level.make(0),
      green: Level.make(0),
      red: Level.make(0.1),
    });
  });
});
