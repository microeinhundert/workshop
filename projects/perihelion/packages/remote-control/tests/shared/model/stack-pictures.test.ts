import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { ScreenPresetsCommand } from '#src/shared/model/screen-preset.ts';
import { ScreensCommand } from '#src/shared/model/screens-command.ts';

/**
 * Reads a command of the screens from its JSON text.
 */
const readScreens = Schema.decodeEffect(Schema.fromJsonString(ScreensCommand));

/**
 * Reads the screen presets of a command from its JSON text.
 */
const readPresets = Schema.decodeEffect(Schema.fromJsonString(ScreenPresetsCommand));

/**
 * Commands of a use whose layers draw no more than 24 pictures, each with why.
 */
const DRAWN = [
  { text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}]}]}', why: 'eight echoes split are 24' },
  {
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo"}, {"kind": "split"}]}, {"name": "B", "generator": "rings", "effects": [{"kind": "echo", "count": 5}, {"kind": "split"}]}]}]}',
    why: 'an echo without a count has 3, so it and one of 5 are 24, both split',
  },
  {
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "echo", "count": 2}, {"kind": "split"}]}, {"name": "B", "generator": "rings"}]}]}',
    why: 'the later of two echoes is drawn',
  },
  {
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "glitch"}, {"kind": "echo", "count": 8}, {"kind": "split"}, {"kind": "glitch"}]}]}]}',
    why: 'a split and glitches of one layer part its colours once',
  },
  {
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}, {"name": "B", "generator": "rings"}], "overrides": [{"name": "a", "effects": [{"kind": "invert"}]}]}]}',
    why: 'an override’s effects take the place of its layer’s, capitals aside',
  },
  { text: '{"uses": [{"preset": "House", "overrides": [{"name": "A", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}]}]}', why: 'the client does not know what a preset holds' },
  {
    text: '{"uses": [{"layers": [{"name": "A", "generator": "drawing", "drawing": "Logo", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}]}]}',
    why: 'a drawing counts as the one picture it takes at least, since only the stage knows how many',
  },
  {
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 7}, {"kind": "split"}], "mask": {"drawing": "Logo", "effects": [{"kind": "echo", "count": 2}, {"kind": "glitch"}]}}]}]}',
    why: 'a mask counts beside its layer, and a glitch parts nothing of it',
  },
  {
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}], "overrides": [{"name": "A", "mask": {"level": 0.5}}]}]}',
    why: 'an override gives a layer without a mask none where it names no drawing',
  },
  { text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "echo", "count": 8}]}]}]}', why: 'eight echoes posterised are 24' },
  {
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "echo", "count": 4}]}, {"name": "B", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "echo", "count": 4}]}]}]}',
    why: 'two layers of four echoes, both posterised, are 24',
  },
  { text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "split"}, {"kind": "echo", "count": 2}]}]}]}', why: 'two echoes split and posterised are 18' },
  {
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "echo", "count": 7}, {"kind": "posterise"}], "mask": {"drawing": "Logo", "effects": [{"kind": "echo", "count": 3}]}}]}]}',
    why: 'a layer posterised twice counts three times once, and its mask by its echoes alone',
  },
];

/**
 * Commands of a use whose layers draw more, each with how many.
 */
const REFUSED = [
  { pictures: 25, text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}, {"name": "B", "generator": "rings"}]}]}', why: 'a plain layer beside 24' },
  {
    pictures: 25,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": {"values": [8]}, "wet": 0}, {"kind": "split"}]}, {"name": "B", "generator": "rings"}]}]}',
    why: 'an echo that does not show and a count in a list',
  },
  {
    pictures: 25,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "glitch", "wet": 0}, {"kind": "echo", "count": 8}]}, {"name": "B", "generator": "rings"}]}]}',
    why: 'a glitch, which counts as a split does',
  },
  {
    pictures: 25,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": {"phaser": {"steps": [{"value": 8}, {"value": 2}]}}}, {"kind": "split"}]}, {"name": "B", "generator": "rings"}]}]}',
    why: 'a phaser, by its highest step',
  },
  {
    pictures: 27,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo"}, {"kind": "split"}]}, {"name": "B", "generator": "rings", "effects": [{"kind": "echo", "count": 6}, {"kind": "split"}]}]}]}',
    why: 'an echo without a count, which has 3',
  },
  {
    pictures: 25,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings"}, {"name": "B", "generator": "rings"}], "overrides": [{"name": "a", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}]}]}',
    why: 'the effects of an override',
  },
  {
    pictures: 25,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}, {"name": "B", "generator": "rings"}], "overrides": [{"name": "A", "effects": []}]}]}',
    why: 'an override without effects, which leaves its layer’s',
  },
  {
    pictures: 25,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "drawing", "drawing": "Logo", "effects": [{"kind": "echo", "count": 8}, {"kind": "glitch"}]}, {"name": "B", "generator": "drawing", "drawing": "Logo"}]}]}',
    why: 'a drawing, by its echoes and its glitch',
  },
  {
    pictures: 25,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}], "mask": {"drawing": "Logo"}}]}]}',
    why: 'a mask',
  },
  {
    pictures: 27,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}], "mask": {"drawing": "Logo"}}], "overrides": [{"name": "a", "mask": {"effects": [{"kind": "echo", "count": 3}]}}]}]}',
    why: 'the echoes an override gives a mask',
  },
  {
    pictures: 25,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}], "overrides": [{"name": "A", "mask": {"drawing": "Logo"}}]}]}',
    why: 'the mask an override gives',
  },
  { pictures: 27, text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "split"}, {"kind": "echo", "count": 3}]}]}]}', why: 'three echoes, split and posterised' },
  {
    pictures: 30,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "echo", "count": 5}]}, {"name": "B", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "echo", "count": 5}]}]}]}',
    why: 'two layers of five echoes, both posterised',
  },
  {
    pictures: 27,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "split"}]}, {"name": "B", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "split"}]}, {"name": "C", "generator": "rings", "effects": [{"kind": "posterise"}, {"kind": "split"}]}]}]}',
    why: 'three layers, each split and posterised',
  },
  {
    pictures: 25,
    text: '{"uses": [{"layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "posterise", "wet": 0}, {"kind": "echo", "count": 8}]}, {"name": "B", "generator": "rings"}]}]}',
    why: 'a posterise that does not show',
  },
];

describe('How many pictures a picture’s layers draw', () => {
  it.effect.each(DRAWN)('are taken where $why', ({ text }) => {
    return Effect.gen(function* () {
      const { uses } = yield* readScreens(text);

      assert.lengthOf(uses, 1);
    });
  });

  it.effect.each(REFUSED)('are refused past 24: $why', ({ pictures, text }) => {
    return Effect.gen(function* () {
      const { message } = yield* Effect.flip(readScreens(text));

      assert.include(message, '["uses"][0]["layers"]');
      assert.include(message, `draw ${pictures} pictures, and may draw 24`);
    });
  });

  it.effect('are refused of a screen preset too', () => {
    return Effect.gen(function* () {
      const { message } = yield* Effect.flip(readPresets('{"presets": [{"name": "House", "layers": [{"name": "A", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}, {"name": "B", "generator": "rings"}]}]}'));

      assert.include(message, '["presets"][0]["layers"]');
      assert.include(message, 'draw 25 pictures, and may draw 24');
    });
  });
});
