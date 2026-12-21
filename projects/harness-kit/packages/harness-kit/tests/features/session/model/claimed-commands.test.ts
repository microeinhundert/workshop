import { assert, describe, it } from '@effect/vitest';

import { claimingFolders } from '#src/features/session/model/claimed-commands.ts';

/**
 * Where the lines of these tests start.
 */
const START = {
  cwd: '/work/repository',
  environment: {
    HOME: '/home/agent',
  },
};

/**
 * The commands that claim a branch in these tests.
 */
const COMMANDS = {
  git: ['push'],
  pullRequest: ['create'],
};

describe('claimingFolders', () => {
  it('places a git -C through a variable the line sets, and claims no folder for one it cannot know', () => {
    assert.deepStrictEqual(claimingFolders('D=/work/other; git -C "$D" push', START, COMMANDS), ['/work/other']);
    assert.deepStrictEqual(claimingFolders('git -C "$UNSET" push; git -C "$(pick)" push', START, COMMANDS), []);
  });
});
