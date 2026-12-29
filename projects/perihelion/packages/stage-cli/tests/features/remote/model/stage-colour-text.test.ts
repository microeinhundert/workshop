import { describe, it } from '@effect/vitest';
import { assertNone, assertSuccess } from '@effect/vitest/utils';
import { Level, PresetName } from '@microeinhundert/perihelion-remote-control';
import { Schema } from 'effect';

import { StageColourText } from '#src/features/remote/model/stage-colour-text.ts';

/**
 * Reads a colour as a person types it.
 */
const readColour = Schema.decodeResult(StageColourText);

/**
 * Reads a colour as a person types it, none where the text is no colour.
 */
const decodeColour = Schema.decodeOption(StageColourText);

/**
 * Writes a colour as a person types it.
 */
const writeColour = Schema.encodeResult(StageColourText);

describe('Stage colour text', () => {
  it('reads a preset’s name as the colour that follows it, and writes it back', () => {
    const colour = {
      preset: PresetName.make('House red'),
    };

    assertSuccess(readColour('House red'), colour);
    assertSuccess(writeColour(colour), 'House red');
  });

  it('reads the channels of a colour, and writes them back', () => {
    const colour = {
      blue: Level.make(0.05),
      green: Level.make(0.1),
      red: Level.make(1),
    };

    assertSuccess(readColour('1,0.1,0.05'), colour);
    assertSuccess(writeColour(colour), '1,0.1,0.05');
  });

  it.each([
    {
      text: '',
    },
    {
      text: '2,0,0',
    },
    {
      text: '1,0',
    },
    {
      text: 'House red!',
    },
  ])('refuses "$text", which is neither', ({ text }) => {
    assertNone(decodeColour(text));
  });
});
