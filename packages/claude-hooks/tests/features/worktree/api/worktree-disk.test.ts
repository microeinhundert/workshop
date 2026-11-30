import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { freeKilobytes, installedModules } from '#src/features/worktree/api/worktree-disk.ts';
import { installModules, repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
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

      const modules = yield* installedModules(main).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner(`\t${worktree}/node_modules\n`)));

      assert.deepStrictEqual(modules, [
        {
          kilobytes: Option.none(),
          path: `${worktree}/node_modules`,
        },
      ]);
    });
  });
});
