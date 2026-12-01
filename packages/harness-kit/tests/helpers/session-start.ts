import { Effect, Function, Match, type Schema } from 'effect';

import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';

/**
 * The context a Decision adds to the session, empty when it adds none.
 */
const addedContext = (decision: Decision) => {
  return Match.value(decision).pipe(
    Match.tag('Context', (context) => {
      return context.text;
    }),
    Match.tag('Allow', 'Ask', 'BlockStop', 'Deny', Function.constant('')),
    Match.exhaustive,
  );
};

/**
 * Runs the Policy the constructor builds with the given options at a session start in the given folder, placed there
 * as the kit places a configured Policy, and returns the context it adds to the session, empty when it adds none.
 */
export const sessionStartContext = Effect.fnUntraced(function* (constructor: PolicyConstructor, cwd: string, options: Schema.Json) {
  const rule = yield* Effect.fromResult(constructor.requireRule(options));
  const decision = yield* rule.run(sessionStartIn(cwd)).pipe(placedAt(cwd));

  return addedContext(decision);
});

/**
 * Runs the Policy the constructor builds with the given options on a Bash call from the given folder, placed there as
 * the kit places a configured Policy, and returns the context it adds to the agent's, empty when it adds none.
 */
export const toolCallContext = Effect.fnUntraced(function* (constructor: PolicyConstructor, cwd: string, options: Schema.Json) {
  const rule = yield* Effect.fromResult(constructor.requireRule(options));
  const decision = yield* rule.run(bashIn(cwd, 'git status')).pipe(placedAt(cwd));

  return addedContext(decision);
});
