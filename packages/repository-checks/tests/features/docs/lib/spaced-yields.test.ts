import { assert, describe, it } from '@effect/vitest';

import { spacedYieldLines, vendoredSkillFolders } from '#src/features/docs/lib/spaced-yields.ts';

describe('Spaced yields', () => {
  it('finds the lines of a code block that hold a spaced `yield*`, and none of a delegation, a multiplication or prose', () => {
    const lines = spacedYieldLines('Prose names `yield * `.\n```ts\nconst a = yield* read();\nconst b = yield * read();\nconst c = fields * 2;\n```\n');

    assert.deepStrictEqual(lines, [4]);
  });

  it('names the folders of the skills a lock vendors, and none of a lock that does not decode', () => {
    const folders = vendoredSkillFolders('{ "skills": { "pr": {}, "tdd": {} }, "version": 2 }');

    assert.deepStrictEqual([folders, vendoredSkillFolders('not json')], [['.agents/skills/pr/', '.agents/skills/tdd/'], []]);
  });
});
