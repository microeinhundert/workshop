import { assert, describe, it } from '@effect/vitest';
import { requireStageFields } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect } from 'effect';

import { MUSIC_STRUCT, SCORE_STRUCT } from '#src/shared/model/document-structs.ts';

describe('The reference of a document', () => {
  it.effect.each([
    {
      document: 'the music of a Track',
      names: ['Energy', 'Grid', 'LengthSeconds', 'Onsets', 'Track', 'Version'],
      struct: MUSIC_STRUCT,
    },
    {
      document: 'a Score',
      names: ['Acts', 'ByHand', 'ColourPresets', 'Drawings', 'Lanes', 'Looks', 'Positions', 'ScreenPresets', 'Song', 'Track', 'Version'],
      struct: SCORE_STRUCT,
    },
  ])('has the fields of $document from its Schema', ({ names, struct }) => {
    return Effect.gen(function* () {
      const fields = yield* Effect.fromResult(requireStageFields(struct));

      const found = Array.map(fields, ({ wireName }) => {
        return wireName;
      });

      assert.sameMembers(found, names);
    });
  });
});
