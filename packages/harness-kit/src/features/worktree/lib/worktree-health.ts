import { Array, Effect, Function, Option } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';
import { checkoutBase } from '#src/features/worktree/api/checkout-heads.ts';
import { freeKilobytes, installedModules } from '#src/features/worktree/api/worktree-disk.ts';
import { lowDiskContext, staleBaseContext, uncheckedWorktreeContext, type WorktreeHealthOptions, WorktreeHealthOptionsSchema, type WorktreeHealthSettings, worktreeHealthSettings } from '#src/features/worktree/model/worktree-health.ts';

/**
 * The context when the disk holding `root` has less than the low-disk limit free: none while it has enough. The
 * installs are looked for around `mainRoot`, the main checkout, which holds the worktrees of every agent, and measured
 * and cleared as the project's package manager lays them out.
 */
const diskContext = Effect.fnUntraced(function* (root: string, mainRoot: string, settings: WorktreeHealthSettings) {
  const free = yield* freeKilobytes(root);

  if (Option.isNone(free) || free.value >= settings.lowKilobytes) {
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
 * the one when the disk is nearly full. Both, one, or none (an empty array).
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

/**
 * The worktree-health Policy's rule for the given options: at a session start, checks that the worktree the session
 * works in is based on the main checkout's HEAD and that its disk has room for an install, with a context for each
 * problem.
 */
const worktreeHealthRule = (options: WorktreeHealthOptions): PolicyRule => {
  const settings = worktreeHealthSettings(options);

  return {
    events: ['SessionStart'],
    run: sessionStartRule(
      {
        check: (root) => {
          return worktreeContexts(root, settings);
        },
        unchecked: uncheckedWorktreeContext,
      },
      settings.deadline,
    ),
  };
};

/**
 * The constructor `worktree-health`: `{ "use": "worktree-health", "id": "worktree-health", "options": {
 * "lowDiskGibibytes": 10 } }` warns at a session start when the worktree the session works in (the payload's `cwd`)
 * is neither at the main checkout's HEAD nor a descendant of it, naming the `git merge --ff-only` that brings it up, and
 * when the disk holding it has less free space than the limit, listing the other worktrees' `node_modules` with their
 * sizes and the commands that clear them. A healthy checkout adds nothing, and a check that cannot finish says why. It
 * fails open, and no change of its options loosens a guardrail, since it guards nothing.
 */
export const WORKTREE_HEALTH_CONSTRUCTOR = policyConstructor({
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  make: worktreeHealthRule,
  name: PolicyConstructorNameSchema.make('worktree-health'),
  options: WorktreeHealthOptionsSchema,
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(worktreeHealthSettings(options).deadline);
  },
});
