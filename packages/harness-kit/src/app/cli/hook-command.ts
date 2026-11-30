import { Argument, Command } from 'effect/cli';

import { answerHook } from '#src/features/hook/lib/hook-answer.ts';
import { HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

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
    return answerHook(event);
  },
).pipe(Command.withDescription('Answer a Claude Code hook: read the payload on standard input and exit with the decision'));
