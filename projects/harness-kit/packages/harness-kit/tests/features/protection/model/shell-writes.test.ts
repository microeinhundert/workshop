import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { shellWrites } from '#src/features/protection/model/shell-writes.ts';

/**
 * The paths a command run from `/work` writes.
 */
const writtenPaths = (command: string) => {
  return Array.map(
    shellWrites(command, {
      cwd: '/work',
      environment: {},
    }).writes,
    ({ path }) => {
      return path;
    },
  );
};

describe('shellWrites', () => {
  it('resolves a redirection and a program target from the folder the command runs in', () => {
    assert.deepStrictEqual(writtenPaths('cd sub && echo done > notes.txt'), ['/work/sub/notes.txt']);
    assert.deepStrictEqual(writtenPaths('cd sub && touch a.txt'), ['/work/sub/a.txt']);
  });

  it('reads no local write from a script that runs on a remote host, through a redirection or a program', () => {
    assert.deepStrictEqual(writtenPaths("ssh deploy@host 'echo done > notes.txt'"), []);
    assert.deepStrictEqual(writtenPaths("ssh deploy@host 'touch notes.txt'; parallel -S host 'rm x' ::: a"), []);
  });
});
