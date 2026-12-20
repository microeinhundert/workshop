import { assert, describe, it } from '@effect/vitest';

import { commitFolders } from '#src/features/session/model/commit-places.ts';

describe('commitFolders', () => {
  it('places a commit through a variable the line sets in git -C, and counts one it cannot place for the line folder', () => {
    assert.deepStrictEqual(commitFolders('D=/work/other; git -C "$D" commit -m x', '/work/repository'), ['/work/other']);
    assert.deepStrictEqual(commitFolders('git -C "$UNSET/sub" commit -m x', '/work/repository'), ['/work/repository']);
  });
});
