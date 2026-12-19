import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { type ProblemRow, problemsWith } from '#tests/helpers/config-references.ts';

describe('Config references of the lane npm stages into', () => {
  it.effect.each<ProblemRow>([
    {
      fields: {
        lanes: {
          prod: {
            approval: false,
            source: 'release',
          },
        },
      },
      problem: '`lanes.prod.approval` is `false`, but `targets[0]` is an npm target and npm stages every version into this lane until a maintainer approves it: set `approval: true`',
      title: 'no approval on the release lane an npm target stages into',
    },
  ])('finds $title', ({ fields, problem }) => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith(fields);

      assert.deepStrictEqual(problems, [problem]);
    });
  });
});
