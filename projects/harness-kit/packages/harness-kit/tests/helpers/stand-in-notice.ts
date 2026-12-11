import { Effect, Function, Option } from 'effect';

import { configuredPolicies } from '#src/features/config/lib/policy-source.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * What the Policies the stand-in constructors build from the configuration at the given root tell a session that
 * starts there: the context, else `nothing`. A configuration error says so here, since it never blocks a tool call.
 */
export const standInStartNotice = Effect.fn('standInStartNotice')(function* (root: string) {
  const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));
  const verdict = yield* dispatchHook(list.policies, sessionStartIn(root)).pipe(inProject(root));

  return Option.getOrElse(verdict.context, Function.constant('nothing'));
});
