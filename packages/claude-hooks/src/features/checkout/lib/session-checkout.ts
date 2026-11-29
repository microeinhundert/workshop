import { Effect, Function, Option } from 'effect';

import { checkoutRoot } from '#src/features/checkout/api/checkout-root.ts';
import { decodeSessionStartInput } from '#src/features/checkout/model/session-start-input.ts';
import { hookInput } from '#src/shared/lib/hook-input.ts';
import { HookInputInvalid } from '#src/shared/model/hook-failures.ts';

/**
 * Why the hook could not tell which checkout the session works in.
 */
const UNREADABLE_INPUT = HookInputInvalid.make({
  message: 'The session-start hook could not read the working directory of the session from its input.',
});

/**
 * The checkout the session works in: the git top level of the `cwd` in the SessionStart input on standard input, or
 * that `cwd` itself when it is inside no checkout. For an agent in a git worktree this is the worktree, not the
 * checkout `$CLAUDE_PROJECT_DIR` names.
 */
export const sessionCheckout = Effect.gen(function* () {
  const { cwd } = yield* Effect.flatMap(hookInput, decodeSessionStartInput);
  const root = yield* checkoutRoot(cwd);

  return Option.getOrElse(root, Function.constant(cwd));
}).pipe(Effect.mapError(Function.constant(UNREADABLE_INPUT)));
