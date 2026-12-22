import { assert, describe, it } from '@effect/vitest';

import { staleLockIndexContext } from '#src/features/codegraph/model/codegraph-context.ts';

describe('the contexts of CodeGraph', () => {
  it.each([
    {
      root: "/work/it's $(id)",
      word: "'/work/it'\\''s $(id)'",
    },
    {
      root: '/work/👩\u200D💻/repo',
      word: "'/work/👩\u200D💻/repo'",
    },
  ])('name the checkout $root in the commands that clear a stale lock as one word of the shell', ({ root, word }) => {
    const context = staleLockIndexContext(root, 'the lock remains', 'npx');

    assert.include(context, `run \`npx codegraph unlock ${word}\`, then \`npx codegraph sync ${word}\`.`);
  });

  it('name no checkout in those commands whose path cannot be printed, and say where to run them', () => {
    const context = staleLockIndexContext('/work/a\nb', 'the lock remains', 'npx');

    assert.include(context, 'in that checkout, run `npx codegraph unlock`, then `npx codegraph sync`.');
    assert.notInclude(context, '\nb');
  });
});
