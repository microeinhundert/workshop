import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { sessionCheckout } from '#src/features/checkout/lib/session-checkout.ts';
import { startCodeGraphSession } from '#src/features/codegraph/lib/codegraph-session-start.ts';

/**
 * `codegraph-session-start`: the `SessionStart` hook that syncs the CodeGraph index of the checkout the session works
 * in (the `cwd` of the hook's input) and tells the agent to ask CodeGraph first.
 */
export const codeGraphSessionStartCommand = Command.make('codegraph-session-start', {}, () => {
  return Effect.flatMap(sessionCheckout, startCodeGraphSession);
}).pipe(Command.withDescription('Sync the CodeGraph index at session start and tell the agent to ask CodeGraph first'));
