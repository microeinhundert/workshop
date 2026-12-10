import { Effect, type Option } from 'effect';

import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { answerHook } from '#src/features/hook/lib/hook-answer.ts';
import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';

/**
 * Answers the hook of the given event with the Policies of the configuration `--config` names, or the one at the
 * repository root, in a scope that keeps the configuration's adapters until the hook has answered. Both the bin's hook
 * call (`harness-kit-program.ts`) and the `hook` subcommand answer through it.
 */
export const answerConfiguredHook = Effect.fn('answerConfiguredHook')(function* (event: HookEvent, config: Option.Option<string>) {
  const policySource = yield* PolicySource;

  return yield* answerHook(event).pipe(Effect.provideServiceEffect(HookPolicies, policySource.policiesFor(config)));
}, Effect.scoped);
