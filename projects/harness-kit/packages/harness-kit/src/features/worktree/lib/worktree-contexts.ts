import { Array, ByteSize, Effect, Function, Option } from 'effect';

import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { checkoutBase } from '#src/features/worktree/api/checkout-heads.ts';
import { freeSpace, installedModules } from '#src/features/worktree/api/worktree-disk.ts';
import { lowDiskContext, staleBaseContext, type WorktreeHealthSettings } from '#src/features/worktree/model/worktree-health.ts';

/**
 * The context when the disk holding `root` has less than the low-disk limit free: none while it has enough. The
 * installs are looked for around `mainRoot`, the main checkout, which holds the worktrees of every agent, and measured
 * and cleared as the project's package manager lays them out.
 */
const diskContext = Effect.fnUntraced(function* (root: string, mainRoot: string, settings: WorktreeHealthSettings) {
  const free = yield* freeSpace(root);

  if (Option.isNone(free) || ByteSize.isGreaterThanOrEqualTo(free.value, settings.lowDisk)) {
    return Option.none<string>();
  }

  const manager = yield* projectPackageManager(root);

  const modules = yield* installedModules(
    {
      mainRoot,
      root,
      worktreesFolder: settings.worktreesFolder,
    },
    settings.measureTimeout,
    Option.isSome(manager.storePrune),
  );

  return Option.some(
    lowDiskContext(root, free.value, {
      modules,
      storePrune: manager.storePrune,
    }),
  );
});

/**
 * The contexts for the checkout at `root`: the warning when a worktree is not based on the main checkout's HEAD, and
 * the one when the disk is nearly full. Both, one, or none (an empty array). It runs git, `df` and `du`, so the rule
 * loads it only when a check runs (`worktree-health-rule.ts`).
 */
export const worktreeContexts = Effect.fn('worktreeContexts')(function* (root: string, settings: WorktreeHealthSettings) {
  const base = yield* checkoutBase(root);

  const staleBase = Option.filter(base, ({ current, worktree }) => {
    return worktree && !current;
  }).pipe(
    Option.map((stale) => {
      return staleBaseContext(root, stale);
    }),
  );

  const mainRoot = Option.match(base, {
    onNone: Function.constant(root),
    onSome: (checkout) => {
      return checkout.mainRoot;
    },
  });

  const lowDisk = yield* diskContext(root, mainRoot, settings);

  return Array.getSomes([staleBase, lowDisk]);
});
