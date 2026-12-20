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
});
