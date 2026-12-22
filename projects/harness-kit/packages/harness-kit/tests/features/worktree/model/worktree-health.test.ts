import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Option } from 'effect';

import { lowDiskContext, staleBaseContext, worktreeHealthSettings } from '#src/features/worktree/model/worktree-health.ts';

describe('Worktree health', () => {
  describe('worktreeHealthSettings', () => {
    it('counts a disk with less than 10 GiB free as low when the options name no limit', () => {
      assert.deepStrictEqual(worktreeHealthSettings({}).lowDisk, ByteSize.gibibytes(10));
    });

    it('keeps the low-disk limit the options name', () => {
      assert.deepStrictEqual(
        worktreeHealthSettings({
          lowDisk: ByteSize.megabytes(1500),
        }).lowDisk,
        ByteSize.megabytes(1500),
      );
    });
  });

  describe('staleBaseContext', () => {
    it.each([
      {
        forward: "run `git -C '/work/it'\\''s $(id)/a' merge --ff-only deadbeef`",
        root: "/work/it's $(id)/a",
        what: 'as one word of the shell',
      },
      {
        forward: "run `git -C '/work/👩\u200D💻/repo' merge --ff-only deadbeef`",
        root: '/work/👩\u200D💻/repo',
        what: 'with the joiner it needs',
      },
      {
        forward: 'in it, run `git merge --ff-only deadbeef`',
        root: '/work/a\nb',
        what: 'not at all where its path cannot be printed',
      },
    ])('names the worktree in the fast-forward $what', ({ forward, root }) => {
      const context = staleBaseContext(root, {
        behind: true,
        current: false,
        head: 'c0ffee00',
        mainHead: 'deadbeef',
        mainRoot: '/work/main',
        worktree: true,
      });

      assert.include(context, `check the base before installing dependencies here: ${forward}, which`);
      assert.notInclude(context, '\n');
    });
  });

  describe('lowDiskContext', () => {
    it('prints the free space and each measured install in binary units with one decimal, and an unmeasured install without a size', () => {
      const context = lowDiskContext('/repo', ByteSize.kibibytes(9_961_472), {
        modules: [
          {
            path: '/repo/.claude/worktrees/a/node_modules',
            size: Option.some(ByteSize.kibibytes(1_610_613)),
          },
          {
            path: '/repo/.claude/worktrees/b/node_modules',
            size: Option.some(ByteSize.kibibytes(812)),
          },
          {
            path: '/repo/.claude/worktrees/c/node_modules',
            size: Option.none(),
          },
        ],
        storePrune: Option.none(),
      });

      assert.include(context, 'Only 9.5 GiB are free on the disk of /repo;');
      assert.include(context, '3 other worktree install(s) hold a node_modules: /repo/.claude/worktrees/a/node_modules (1.5 GiB), /repo/.claude/worktrees/b/node_modules (812 KiB), /repo/.claude/worktrees/c/node_modules.');
    });

    it('labels a size of a whole number of gibibytes without a decimal', () => {
      const context = lowDiskContext('/repo', ByteSize.gibibytes(4), {
        modules: Array.empty(),
        storePrune: Option.none(),
      });

      assert.include(context, 'Only 4 GiB are free');
    });
  });
});
