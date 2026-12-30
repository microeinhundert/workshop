import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Option, Schema } from 'effect';

import { StageValue, wordsOf } from '#src/shared/model/reference/stage-field.ts';
import { requireStageFields } from '#src/shared/model/reference/stage-fields.ts';

describe('requireStageFields on a channel', () => {
  it('reads a channel as its single value and the fields that spread it, and the words of the single value as its own', () => {
    const measure = Schema.Literals(['open', 'closed']);
    const written = Schema.Literals(['Open', 'Closed']);

    const fields = requireStageFields({
      client: Schema.Struct({
        shutter: Schema.Union(
          [
            measure,
            Schema.Struct({
              values: Schema.Array(measure).check(Schema.isMinLength(1)),
            }),
          ],
          {
            mode: 'oneOf',
          },
        ),
      }),
      wire: Schema.Struct({
        Shutter: Schema.Struct({
          Values: Schema.Array(written),
        }),
      }),
    });

    const single = StageValue.Words({
      words: [
        {
          name: 'open',
          wireName: 'Open',
        },
        {
          name: 'closed',
          wireName: 'Closed',
        },
      ],
    });

    const channel = StageValue.Channel({
      fields: [
        {
          description: '',
          fallback: Option.none(),
          isRepeated: false,
          name: 'values',
          value: StageValue.List({
            element: single,
            least: Option.some(1),
            most: Option.none(),
          }),
          wireName: 'Values',
        },
      ],
      single,
    });

    assertSuccess(fields, [
      {
        description: '',
        fallback: Option.none(),
        isRepeated: false,
        name: 'shutter',
        value: channel,
        wireName: 'Shutter',
      },
    ]);
    assert.deepStrictEqual(wordsOf(channel), wordsOf(single));
  });
});
