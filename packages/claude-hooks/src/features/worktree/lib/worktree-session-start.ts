import { Array, Console, Duration, Effect, Function, Option } from 'effect';

import { checkoutBase } from '#src/features/worktree/api/checkout-heads.ts';
import { freeKilobytes, installedModules } from '#src/features/worktree/api/worktree-disk.ts';
import { lowDiskContext, staleBaseContext, uncheckedWorktreeContext } from '#src/features/worktree/model/worktree-context.ts';
import { SESSION_START_DEADLINE } from '#src/shared/model/session-start-deadline.ts';

/**
 * The context when the disk holding `root` has less than `lowKilobytes` free: none while it has enough. The installs are looked for below
 * `mainRoot`, the main checkout, which holds the worktrees of every agent.
 */
const diskContext = Effect.fnUntraced(function* (root: string, mainRoot: string, lowKilobytes: number) {
  const free = yield* freeKilobytes(root);

  if (Option.isNone(free) || free.value >= lowKilobytes) {
    return Option.none<string>();
  }

  const modules = yield* installedModules(mainRoot, root);

  return Option.some(lowDiskContext(root, free.value, modules));
});

/**
 * The contexts for the checkout at `root`: the warning when a worktree is not based on the main checkout's HEAD, and the
 * one when the disk is nearly full. Both, one, or none (an empty array).
 */
const worktreeContexts = Effect.fnUntraced(function* (root: string, lowKilobytes: number) {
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

  const lowDisk = yield* diskContext(root, mainRoot, lowKilobytes);

  return Array.getSomes([staleBase, lowDisk]);
});

/**
 * Checks that a worktree at `root` is based on the main checkout's HEAD and that the disk has room for an install, and
 * prints a context for each problem; Claude Code adds what a `SessionStart` hook prints to the session. A healthy checkout
 * prints nothing, the disk counts as low below `lowKilobytes` free, and a check that cannot finish never stops the session: it prints why instead.
 * The check gets `deadline` (the command's {@link SESSION_START_DEADLINE} less what reading its input took) to finish;
 * after that it is interrupted, which waits for any command it started to be killed.
 */
export const startWorktreeSession = Effect.fn('startWorktreeSession')(function* (root: string, lowKilobytes: number, deadline: Duration.Duration = SESSION_START_DEADLINE) {
  const contexts = yield* worktreeContexts(root, lowKilobytes).pipe(
    Effect.timeout(deadline),
    Effect.catchTags({
      PlatformError: (cause) => {
        return Effect.succeed([uncheckedWorktreeContext(root, cause.message)]);
      },
      ProcessSignalled: (cause) => {
        return Effect.succeed([uncheckedWorktreeContext(root, `a command was stopped by ${cause.signal}`)]);
      },
      TimeoutError: () => {
        return Effect.succeed([uncheckedWorktreeContext(root, `the session-start checks took longer than ${Duration.format(SESSION_START_DEADLINE)} in all`)]);
      },
    }),
    Effect.catchDefect((defect) => {
      return Effect.succeed([uncheckedWorktreeContext(root, `the check crashed: ${globalThis.String(defect)}`)]);
    }),
  );

  yield* Effect.forEach(
    contexts,
    (context) => {
      return Console.log(context);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
