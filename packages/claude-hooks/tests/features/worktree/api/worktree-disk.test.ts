import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Path } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { freeKilobytes, installedModules } from '#src/features/worktree/api/worktree-disk.ts';
import { git, installModules, repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { printingSpawner } from '#tests/helpers/scripted-spawner.ts';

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

      const modules = yield* installedModules(main, main).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner(`\t${worktree}/node_modules\n`)));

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

      const modules = yield* installedModules(main, worktree).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner('')));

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

      const modules = yield* installedModules(main, main);

      assert.deepStrictEqual(
        Array.map(modules, (module) => {
          return module.path;
        }),
        [path.join(worktree, 'node_modules'), path.join(outside, 'node_modules')],
      );
    });
  });
});
