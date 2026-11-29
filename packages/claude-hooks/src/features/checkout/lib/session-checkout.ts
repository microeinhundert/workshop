import { Duration, Effect, Function, Option } from 'effect';

import { checkoutRoot } from '#src/features/checkout/api/checkout-root.ts';
import { decodeSessionStartInput } from '#src/features/checkout/model/session-start-input.ts';
import { hookInput } from '#src/shared/lib/hook-input.ts';
import { CheckoutSearchFailed, HookInputInvalid } from '#src/shared/model/hook-failures.ts';

/**
 * How long finding the checkout may take; Claude Code stops a `SessionStart` hook after the timeout of its
 * configuration, and the CodeGraph and workspace hooks need the rest of it.
 */
const CHECKOUT_TIMEOUT = Duration.seconds(5);

/**
 * The failure with the given message: the input of the hook is unusable.
 */
const invalidInput = (message: string) => {
  return Effect.fail(
    HookInputInvalid.make({
      message: `The session-start hook could not read the working directory of the session: ${message}`,
    }),
  );
};

/**
 * The failure with the given message: the search for the checkout failed.
 */
const searchFailed = (message: string) => {
  return Effect.fail(
    CheckoutSearchFailed.make({
      message: `The session-start hook could not tell which checkout the session works in: ${message}`,
    }),
  );
};

/**
 * The SessionStart input on standard input, as the part the hook reads; each way it can fail has its own message.
 */
const sessionStartInput = Effect.flatMap(hookInput, decodeSessionStartInput).pipe(
  Effect.catchTags({
    PlatformError: (cause) => {
      return invalidInput(`its standard input could not be read (${cause.message})`);
    },
    SchemaError: Function.constant(invalidInput('its input is not JSON with a working directory (cwd)')),
  }),
);

/**
 * The checkout the session works in: the git top level of the `cwd` in the SessionStart input on standard input, or
 * that `cwd` itself when it is inside no checkout. For an agent in a git worktree this is the worktree, not the
 * checkout `$CLAUDE_PROJECT_DIR` names. It fails with `HookInputInvalid` when the input cannot be read or has no working
 * directory, and with `CheckoutSearchFailed` when the walk up the folders fails or, input included, takes longer than
 * {@link CHECKOUT_TIMEOUT}.
 */
export const sessionCheckout = Effect.gen(function* () {
  const { cwd } = yield* sessionStartInput;

  const root = yield* checkoutRoot(cwd).pipe(
    Effect.catchTag('PlatformError', (cause) => {
      return searchFailed(`the search for its .git failed (${cause.message})`);
    }),
  );

  return Option.getOrElse(root, Function.constant(cwd));
}).pipe(Effect.timeout(CHECKOUT_TIMEOUT), Effect.catchTag('TimeoutError', Function.constant(searchFailed(`it took longer than ${Duration.format(CHECKOUT_TIMEOUT)}`))));
