import { Effect, Function } from 'effect';
import { Command } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { explainedPolicies } from '#src/features/config/lib/policy-source.ts';
import { explainHook } from '#src/features/hook/lib/hook-explain.ts';

/**
 * Explains the payload on standard input with the Policies of the configuration `--config` names, or the one at the
 * repository root.
 */
const explainConfigured = Effect.gen(function* () {
  const configFlag = yield* ConfigFlag;
  const policies = yield* explainedPolicies(configFlag);

  return yield* explainHook(policies);
});

/**
 * `explain`: what the hook would answer the payload on standard input, and why, without its side effects.
 */
export const explainCommand = Command.make('explain', {}, Function.constant(explainConfigured)).pipe(
  Command.withDescription('Print the Policies that run for the Claude Code payload on standard input, each Decision and its timing, and the merged answer, without writing session state'),
);
