import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { trackedPaths } from '#src/shared/lib/tracked-paths.ts';

describe('tracked paths', () => {
  it('reads the regular files of a staged listing and leaves out symbolic links and submodules', () => {
    const output = Array.join(['100644 aaaa 0\tREADME.md', '120000 bbbb 0\tCLAUDE.md', '160000 cccc 0\tvendor/lib', '100755 dddd 0\tscripts/run me.sh', ''], '\u0000');

    assert.deepStrictEqual(trackedPaths(output), ['README.md', 'scripts/run me.sh']);
  });
});
