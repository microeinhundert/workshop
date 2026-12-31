import { assert, describe, it } from '@effect/vitest';
import { placedFields, requireStageFields } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { MUSIC_STRUCT, SCORE_STRUCT } from '@microeinhundert/perihelion-score/score-reference';
import { Array, Effect } from 'effect';

import { filePathOf, pathText } from '#src/shared/model/file-path.ts';

describe('A place in a file', () => {
  it.effect.each([
    {
      document: 'the music of a Track',
      struct: MUSIC_STRUCT,
    },
    {
      document: 'a Score',
      struct: SCORE_STRUCT,
    },
  ])('has the names that $document gives its fields', ({ struct }) => {
    return Effect.gen(function* () {
      const fields = yield* Effect.fromResult(requireStageFields(struct));

      const misnamed = Array.filter(placedFields(fields, ''), ({ field }) => {
        return pathText(filePathOf({}, [field.name])) !== field.wireName;
      });

      assert.deepStrictEqual(
        Array.map(misnamed, ({ path }) => {
          return path;
        }),
        [],
      );
    });
  });

  it.each([
    {
      json: {
        Lanes: [
          {
            Gap: 4,
          },
        ],
      },
      path: ['Lanes', 0, 'gap'],
      text: 'Lanes[0].Gap',
      what: 'by the names of the file and of the code',
    },
    {
      json: {
        Color: {
          Color: {
            Preset: 'Ice',
          },
        },
      },
      path: ['color', 'preset'],
      text: 'Color.Color.Preset',
      what: 'in a field that repeats its name',
    },
    {
      json: {
        Color: {
          Values: [
            {
              Preset: 'Ice',
            },
          ],
        },
      },
      path: ['color', 'preset'],
      text: 'Color.Values[0].Preset',
      what: 'at the one value of a channel',
    },
    {
      json: {
        Index: {
          Index: 4,
        },
      },
      path: ['index'],
      text: 'Index',
      what: 'at a field that repeats its name',
    },
    {
      json: {
        Clips: [],
      },
      path: ['clips', 2, 'isChangedByHand'],
      text: 'Clips[2].bIsChangedByHand',
      what: 'that the file does not have',
    },
    {
      json: {
        Clips: [{}],
      },
      path: ['Clips', 0, 'bIsChangedByHand'],
      text: 'Clips[0].bIsChangedByHand',
      what: 'that the file does not have, by the name of the file',
    },
  ])('is told $what', ({ json, path, text }) => {
    assert.strictEqual(pathText(filePathOf(json, path)), text);
  });
});
