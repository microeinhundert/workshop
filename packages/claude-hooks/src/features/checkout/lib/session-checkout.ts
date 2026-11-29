import { Duration, Effect, Function, Option } from 'effect';

import { checkoutRoot } from '#src/features/checkout/api/checkout-root.ts';
import { decodeSessionStartInput } from '#src/features/checkout/model/session-start-input.ts';
import { hookInput } from '#src/shared/lib/hook-input.ts';
import { HookInputInvalid } from '#src/shared/model/hook-failures.ts';

/**
 * How long finding the checkout may take; Claude Code stops a `SessionStart` hook after the timeout of its
 * configuration, and the CodeGraph and workspace hooks need the rest of it.
 */
const CHECKOUT_TIMEOUT = Duration.seconds(5);

/**
 * The failure with the given message.
 */
const unreadable = (message: string) => {
  return Effect.fail(
    HookInputInvalid.make({
      message: `The session-start hook could not tell which checkout the session works in: ${message}`,
    }),
  );
};

/**
 * The checkout the session works in: the git top level of the `cwd` in the SessionStart input on standard input, or
 * that `cwd` itself when it is inside no checkout. For an agent in a git worktree this is the worktree, not the
 * checkout `$CLAUDE_PROJECT_DIR` names. It fails with `HookInputInvalid` when the input has no working directory, when
 * the walk up the folders fails or when it takes longer than {@link CHECKOUT_TIMEOUT}.
 */
export const sessionCheckout = Effect.gen(function* () {
  const { cwd } = yield* Effect.flatMap(hookInput, decodeSessionStartInput);
  const root = yield* checkoutRoot(cwd);

  return Option.getOrElse(root, Function.constant(cwd));
}).pipe(
  Effect.timeout(CHECKOUT_TIMEOUT),
  Effect.catchTags({
    PlatformError: (cause) => {
      return unreadable(`the search for its .git failed (${cause.message})`);
    },
    SchemaError: Function.constant(unreadable('its input is not JSON with a working directory (cwd)')),
    TimeoutError: Function.constant(unreadable(`it took longer than ${Duration.format(CHECKOUT_TIMEOUT)}`)),
  }),
);
