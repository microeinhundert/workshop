import { assert, describe, it } from '@effect/vitest';

import { spacedYieldLines } from '#src/features/docs/lib/spaced-yields.ts';

describe('Spaced yields', () => {
  it('finds the lines of a code block that hold a spaced `yield*`, and none of a delegation, a multiplication or prose', () => {
    const lines = spacedYieldLines('Prose names `yield * `.\n```ts\nconst a = yield* read();\nconst b = yield * read();\nconst c = fields * 2;\n```\n');

    assert.deepStrictEqual(lines, [4]);
  });
});
