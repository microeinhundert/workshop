// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect } from 'effect';
import { Argument, Command } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { answerConfiguredHook } from '#src/app/cli/configured-hook.ts';
import { HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * `hook <event>`: the command a Claude Code hook configuration runs for one event, with the event's payload on standard
 * input. The bin answers the forms a hook configuration writes without the command line (`harness-kit-program.ts`);
 * this subcommand answers the rest, such as a hook call with `--log-level`.
 */
export const hookCommand = Command.make(
  'hook',
  {
    event: Argument.Literals('event', HookEventSchema.literals).pipe(Argument.withDescription('The Claude Code hook event the payload is sent for')),
  },
  ({ event }) => {
    return Effect.flatMap(ConfigFlag, (config) => {
      return answerConfiguredHook(event, config);
    });
  },
).pipe(Command.withDescription('Answer a Claude Code hook: read the payload on standard input and exit with the decision'));
