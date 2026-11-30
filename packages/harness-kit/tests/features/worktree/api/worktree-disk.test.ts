import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Option, Path } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { freeKilobytes, installedModules } from '#src/features/worktree/api/worktree-disk.ts';
import { git, installModules, repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { printingSpawner } from '#tests/helpers/scripted-spawner.ts';

/**
 * How long measuring the installs may take in these cases.
 */
const MEASURE = Duration.seconds(4);

/**
 * The search for installs from the checkout at `root` of the main checkout at `mainRoot`, in Claude Code's worktrees
 * folder.
 */
const search = (mainRoot: string, root: string) => {
  return {
    mainRoot,
    root,
    worktreesFolder: '.claude/worktrees',
  };
};

layer(NodeServices.layer, {
  buildPerTest: true,
})('Worktree disk', (it) => {
  it.effect('reads the free kilobytes from the fourth column of the second line of df', () => {
    return Effect.gen(function* () {
      const free = yield* freeKilobytes('/').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner('Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 100 40 60 40% /\n')));

      assert.deepStrictEqual(free, Option.some(60));
    });
  });

  it.effect('has no free kilobytes when the column is not a number', () => {
    return Effect.gen(function* () {
      const free = yield* freeKilobytes('/').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner('Filesystem\n/dev/sda1 100 40  40% /\n')));

      assert.deepStrictEqual(free, Option.none());
    });
  });

  it.effect('lists an install whose du size is empty as unmeasured, not as 0 kilobytes', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithWorktree(false);
      yield* installModules(worktree, 1);

      const modules = yield* installedModules(search(main, main), MEASURE).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner(`\t${worktree}/node_modules\n`)));

      assert.deepStrictEqual(modules, [
        {
          kilobytes: Option.none(),
          path: `${worktree}/node_modules`,
        },
      ]);
    });
  });

  it.effect('leaves out the install of the worktree the session runs in', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithWorktree(false);
      yield* installModules(worktree, 1);

      const modules = yield* installedModules(search(main, worktree), MEASURE).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner('')));

      assert.deepStrictEqual(modules, []);
    });
  });

  it.effect('lists each worktree git registers once, wherever it is, beside those below .claude/worktrees', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { main, worktree } = yield* repositoryWithWorktree(false);
      const outside = path.join(main, 'elsewhere');
      yield* git(main, ['worktree', 'add', '--quiet', '--detach', outside]);
      yield* installModules(worktree, 1);
      yield* installModules(outside, 1);

      const modules = yield* installedModules(search(main, main), MEASURE);

      assert.deepStrictEqual(
        Array.map(modules, (module) => {
          return module.path;
        }),
        [path.join(worktree, 'node_modules'), path.join(outside, 'node_modules')],
      );
    });
  });
});
