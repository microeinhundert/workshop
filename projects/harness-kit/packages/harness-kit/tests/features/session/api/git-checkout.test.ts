import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { failingFileSystem, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Exit, FileSystem, Option, type PlatformError } from 'effect';

import { findCheckout } from '#src/features/session/api/git-checkout.ts';

/**
 * Runs an effect on the real file system, except that reading a file's text fails with the given reason.
 */
const withFailingRead = (reason: PlatformError.SystemErrorTag) => {
  return <Value, Failure, Context>(effect: Effect.Effect<Value, Failure, Context>) => {
    return FileSystem.FileSystem.use((fileSystem) => {
      return Effect.provideService(
        effect,
        FileSystem.FileSystem,
        FileSystem.FileSystem.of({
          ...fileSystem,
          readFileString: failingFileSystem('readFileString', reason).readFileString,
        }),
      );
    });
  };
};

layer(NodeServices.layer)('findCheckout', (it) => {
  it.effect('finds the root, git dir and branch of a repository from a folder below its root', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/feature/login\n',
        'src/app/main.ts': '',
      });

      const checkout = yield* findCheckout(`${root}/src/app`);

      assert.deepStrictEqual(
        checkout,
        Option.some({
          branch: Option.some('feature/login'),
          gitDir: `${root}/.git`,
          root,
        }),
      );
    });
  });

  it.effect.each([
    {
      branch: 'feature/x\u2028y',
    },
    {
      branch: 'feature/x\u00A0',
    },
  ])('reads the whole name of a branch, with a line separator in it or a no-break space at its end: $branch', ({ branch }) => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': `ref: refs/heads/${branch}\n`,
      });

      const checkout = yield* findCheckout(root);

      assert.deepStrictEqual(
        checkout,
        Option.some({
          branch: Option.some(branch),
          gitDir: `${root}/.git`,
          root,
        }),
      );
    });
  });

  it.effect('finds a worktree’s own git dir through its `.git` file', () => {
    return Effect.gen(function* () {
      const main = yield* temporaryDirectory({
        'main/.git/worktrees/wt/HEAD': 'ref: refs/heads/claude/wt\n',
        'wt/.git': 'gitdir: ../main/.git/worktrees/wt\n',
      });

      const checkout = yield* findCheckout(`${main}/wt`);

      assert.deepStrictEqual(
        checkout,
        Option.some({
          branch: Option.some('claude/wt'),
          gitDir: `${main}/main/.git/worktrees/wt`,
          root: `${main}/wt`,
        }),
      );
    });
  });

  it.effect('reads a detached HEAD as no branch', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': '0123456789abcdef0123456789abcdef01234567\n',
      });

      const checkout = yield* findCheckout(root);

      assert.deepStrictEqual(
        Option.flatMap(checkout, (found) => {
          return found.branch;
        }),
        Option.none(),
      );
    });
  });

  it.effect('climbs from a folder that does not exist yet', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const checkout = yield* findCheckout(`${root}/new/folder`);

      assert.deepStrictEqual(
        Option.map(checkout, (found) => {
          return found.root;
        }),
        Option.some(root),
      );
    });
  });

  it.effect('reads a `.git` file that cannot be read as absent and climbs on', () => {
    return Effect.gen(function* () {
      const main = yield* temporaryDirectory({
        'wt/.git': 'gitdir: ../main/.git/worktrees/wt\n',
      });

      const checkout = yield* findCheckout(`${main}/wt`).pipe(withFailingRead('PermissionDenied'));

      assertNone(checkout);
    });
  });

  it.effect('does not read another failure of the `.git` file as an absent one', () => {
    return Effect.gen(function* () {
      const main = yield* temporaryDirectory({
        'wt/.git': 'gitdir: ../main/.git/worktrees/wt\n',
      });

      const exit = yield* findCheckout(`${main}/wt`).pipe(withFailingRead('Unknown'), Effect.exit);

      assert.isTrue(Exit.hasDies(exit));
    });
  });

  it.effect('finds nothing outside a repository', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'notes.md': '',
      });

      const checkout = yield* findCheckout(folder);

      assertNone(checkout);
    });
  });
});
