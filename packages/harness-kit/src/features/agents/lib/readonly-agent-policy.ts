import type { Location } from '@studio/shell-syntax';
import { Array, Effect, Function, Option, pipe } from 'effect';

import type { ReadonlyAgentOptions } from '#src/features/agents/model/readonly-agents.ts';
import { classifyWords } from '#src/features/forge/lib/command-classification.ts';
import { type CommandKind, CommandKindSchema } from '#src/features/forge/model/forge-records.ts';
import { bashRule, refusal } from '#src/features/git/lib/bash-guard.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { programName } from '#src/shared/model/command-words.ts';
import { gitInvocation } from '#src/shared/model/git-invocation.ts';
import { type ScreenedCommand, screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * The forge kinds a read-only agent may not run: every kind of `CommandKindSchema` but those that leave the forge
 * alone or only read it.
 */
const WRITING_KINDS: readonly CommandKind[] = Array.difference(CommandKindSchema.literals, CommandKindSchema.pick(['none', 'read']).literals);

/**
 * The git subcommand a command runs, if it runs git.
 */
const gitSubcommand = (command: ScreenedCommand) => {
  return pipe(
    Array.head(command.words),
    Option.filter((program) => {
      return programName(program) === 'git';
    }),
    Option.flatMap(() => {
      return gitInvocation(Array.drop(command.words, 1)).subcommand;
    }),
  );
};

/**
 * The verb a read-only agent may not run that a command runs: `git <subcommand>` for a refused git subcommand, the
 * command's first words for a forge write.
 */
const forbiddenVerb = Effect.fnUntraced(function* (options: ReadonlyAgentOptions, command: ScreenedCommand) {
  const git = Option.filter(gitSubcommand(command), (subcommand) => {
    return Array.contains(options.git, subcommand);
  });

  if (Option.isSome(git)) {
    return Option.some(`git ${git.value}`);
  }

  if (!options.forgeWrites) {
    return Option.none<string>();
  }

  const kind = yield* classifyWords(command.words);

  return pipe(Array.join(Array.take(command.words, 3), ' '), Option.liftPredicate(Function.constant(Array.contains(WRITING_KINDS, kind))));
});

/**
 * The Decision of `readonly-agents` for a Bash call of a read-only agent: the first command that writes.
 */
const readonlyDecision = (options: ReadonlyAgentOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location) {
    const agent = Option.filter(call.agentType, (type) => {
      return Array.contains(options.agentTypes, type);
    });

    if (Option.isNone(agent)) {
      return Option.none();
    }

    const verbs = yield* Effect.forEach(
      screenedCommands(call.command, start),
      (command) => {
        return forbiddenVerb(options, command);
      },
      {
        concurrency: 1,
      },
    );

    return pipe(
      Array.head(Array.getSomes(verbs)),
      Option.flatMap((verb) => {
        return refusal(`Blocked: ${verb} from the ${agent.value} agent, which only reads.`, 'Do not route around this: report the block in your own output and hand the write back to whoever spawned you.');
      }),
    );
  });
};

/**
 * The rule of `readonly-agents` for the given options, on the `Forge` of its context (GitHub's CLI when none is given).
 */
export const readonlyAgentRule = (options: ReadonlyAgentOptions) => {
  return bashRule(['PreToolUse'], readonlyDecision(options));
};
