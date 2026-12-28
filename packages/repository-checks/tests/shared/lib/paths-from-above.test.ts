import { assert, describe, it } from '@effect/vitest';

import { foldersAbove, pathsFromAbove } from '#src/shared/lib/paths-from-above.ts';

describe('Paths from above', () => {
  it('names the folders of a file from the root down', () => {
    assert.deepStrictEqual(foldersAbove('projects/kit/AGENTS.md'), ['', 'projects', 'projects/kit']);
  });

  it('reads a path from each of them', () => {
    assert.deepStrictEqual(pathsFromAbove('kit/docs/gates.md', 'docs/tests.md'), ['docs/tests.md', 'kit/docs/tests.md', 'kit/docs/docs/tests.md']);
  });
});
