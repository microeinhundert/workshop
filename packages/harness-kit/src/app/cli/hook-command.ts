import { Effect } from 'effect';
import { Argument, Command } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { answerHook } from '#src/features/hook/lib/hook-answer.ts';
import { type HookEvent, HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';

/**
 * Answers the hook of the given event with the Policies of the configuration `--config` names, or the one at the
 * repository root, in a scope that keeps the configuration's adapters until the hook has answered.
 */
const answerConfiguredHook = Effect.fn('answerConfiguredHook')(function* (event: HookEvent) {
  const configFlag = yield* ConfigFlag;
  const policySource = yield* PolicySource;

  return yield* answerHook(event).pipe(Effect.provideServiceEffect(HookPolicies, policySource.policiesFor(configFlag)));
}, Effect.scoped);

/**
 * `hook <event>`: the command a Claude Code hook configuration runs for one event, with the event's payload on standard
 * input.
 */
export const hookCommand = Command.make(
  'hook',
  {
    event: Argument.Literals('event', HookEventSchema.literals).pipe(Argument.withDescription('The Claude Code hook event the payload is sent for')),
  },
  ({ event }) => {
    return answerConfiguredHook(event);
  },
).pipe(Command.withDescription('Answer a Claude Code hook: read the payload on standard input and exit with the decision'));
