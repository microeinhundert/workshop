import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { TrackId } from '@microeinhundert/perihelion-remote-control';
import { Effect, String } from 'effect';

import { scoreReaderFor } from '#src/shared/model/read-documents.ts';
import { exampleText } from '#tests/helpers/format-files.ts';

/**
 * Reads a Score of the example's Track.
 */
const readScore = scoreReaderFor(TrackId.make('ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830'));

layer(NodeServices.layer)('A value that may take one of two forms', (it) => {
  it.effect.each([
    {
      from: '{ "R": 1, "G": 1, "B": 1 }',
      refusal: {
        clip: 'apron-kick',
        message: 'Expected 0 to 1',
        path: 'Lanes[0].Clips[1].Entries[0].Parameters.Color.Values[1].R',
      },
      to: '{ "R": 2, "G": 1, "B": 1 }',
      what: 'the wrong channel of a colour',
    },
    {
      from: '"Generator": "Embers",',
      refusal: {
        clip: 'wall-star',
        message: 'Expected 0 to 65535',
        path: 'Lanes[8].Clips[1].Entries[0].Layers[1].Seed.Seed',
      },
      to: '"Generator": "Embers", "Seed": { "Seed": 65536 },',
      what: 'the wrong seed of a layer',
    },
    {
      from: '"Color": { "Values": [{ "Preset": "Key" }, { "R": 1, "G": 1, "B": 1 }] }',
      refusal: {
        clip: 'apron-kick',
        message: 'Expected a value with a length of at least 1',
        path: 'Lanes[0].Clips[1].Entries[0].Parameters.Color.Values',
      },
      to: '"Color": { "Values": [] }',
      what: 'the empty list of a channel’s colours',
    },
    {
      from: '{ "Group": "Apron", "Position": "Crowd" }',
      refusal: {
        clip: 'apron-wash',
        message: 'Expected no excess property',
        path: 'Lanes[0].Clips[0].Entries[1].Speed',
      },
      to: '{ "Group": "Apron", "Position": "Crowd", "Speed": 1 }',
      what: 'the unknown field of an entry that sends heads to a stored position',
    },
    {
      from: '"Dimmer": { "Values": [0.6] }',
      refusal: {
        clip: 'apron-wash',
        message: 'Expected 0 to 1',
        path: 'Lanes[0].Clips[0].Entries[0].Parameters.Dimmer.Values[0]',
      },
      to: '"Dimmer": { "Values": [6] }',
      what: 'the wrong light of an entry that sets channels',
    },
  ])('is refused for $what alone, and not for the fields of its own form', ({ from, refusal, to }) => {
    return Effect.gen(function* () {
      const text = yield* exampleText('short.score.json');
      const { refusals } = yield* Effect.flip(readScore(String.replace(text, from, to)));

      assert.deepStrictEqual(refusals, [refusal]);
    });
  });

  it.effect('takes the largest seed that the Stage takes', () => {
    return Effect.gen(function* () {
      const text = yield* exampleText('short.score.json');
      const { lanes } = yield* readScore(String.replace(text, '"Generator": "Embers",', '"Generator": "Embers", "Seed": { "Seed": 65535 },'));

      assert.isNotEmpty(lanes);
    });
  });
});
