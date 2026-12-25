import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, String } from 'effect';

import { requireEnumNames } from '#tests/helpers/cpp-text.ts';
import { channelDifferences, glossaryText } from '#tests/helpers/desk-glossary.ts';
import { CHANNEL_ENUM, CHANNEL_HEADER, channelSource } from '#tests/helpers/stage-sources.ts';

/**
 * The channels of the stage's Desk by the names of its enum, in the enum's order.
 */
const stageChannels = Effect.gen(function* () {
  const header = yield* channelSource;

  return yield* Effect.fromResult(requireEnumNames(CHANNEL_HEADER, header, CHANNEL_ENUM));
});

// The client's own list of the channels is held against the same enum with the other enums (`command-ranges.test.ts`).
layer(NodeServices.layer)('The glossary’s Desk against the stage’s channels', (it) => {
  it.effect('names every channel the stage has, and no other', () => {
    return Effect.gen(function* () {
      const glossary = yield* glossaryText;
      const channels = yield* stageChannels;

      assert.deepStrictEqual(channelDifferences(glossary, channels), []);
    });
  });

  it.effect('would fail that check on a channel the glossary leaves out, on one the stage does not have and on a list it cannot find', () => {
    return Effect.gen(function* () {
      const glossary = yield* glossaryText;
      const channels = yield* stageChannels;
      const shortened = String.replace(glossary, ', the **Strobes** and the **Pixel lines**.', ' and the **Strobes**.');
      const reworded = String.replace(glossary, 'Its channels are', 'It has as channels');

      assert.deepStrictEqual(
        [channelDifferences(shortened, channels), channelDifferences(glossary, Array.append(channels, 'Pyro')), channelDifferences(glossary, Array.drop(channels, 1)), channelDifferences(reworded, ['Show', 'Fixtures'])],
        [
          ['the glossary’s Desk leaves out the channel PixelLines'],
          ['the glossary’s Desk leaves out the channel Pyro'],
          ['the stage’s Desk has no channel Show, which the glossary names'],
          ['the glossary’s Desk leaves out the channel Show', 'the glossary’s Desk leaves out the channel Fixtures'],
        ],
      );
    });
  });
});
