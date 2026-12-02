import type { Location } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Function, Option, Result } from 'effect';

import { bashRule, refusal } from '#src/features/git/lib/bash-guard.ts';
import { isLinkedWorktree, isRepository, readLines, toplevel } from '#src/features/git/lib/git-facts.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { namesTarget, stashFix, stashReason, type StashSafetyOptions, stashSubcommand } from '#src/features/git/model/stash-safety.ts';
import { type GitCommand, gitCommands, type GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * The stack a stash command works on, as far as git answers: its entries and, in a linked worktree, that worktree.
 */
const stackReading = Effect.fnUntraced(function* (location: Option.Option<GitLocation>) {
  if (Option.isNone(location)) {
    return {
      entries: Option.none<number>(),
      worktree: Option.none<string>(),
    };
  }

  const entries = yield* readLines(location.value, ['stash', 'list']);
  const linked = yield* isLinkedWorktree(location.value);
  const top = yield* toplevel(location.value);

  return {
    entries: Option.map(entries, Array.length),
    worktree: Option.filter(top, Function.constant(linked)),
  };
});

/**
 * Whether a stash command is judged: one that names its repository always, any other only where its folder lies in a
 * repository or cannot be placed.
 */
const judged = (command: GitCommand) => {
  if (namesTarget(command)) {
    return Effect.succeed(true);
  }

  return Option.match(command.location, {
    onNone: Function.constant(Effect.succeed(true)),
    onSome: isRepository,
  });
};

/**
 * The refused stash commands of a line, in the order written, with their subcommands.
 */
const refusedStashes = (options: StashSafetyOptions, commands: readonly GitCommand[]) => {
  return Array.filterMap(commands, (command) => {
    const subcommand = Option.filter(stashSubcommand(command), (written) => {
      return Option.contains(command.invocation.subcommand, 'stash') && Array.contains(options.refuse, written);
    });

    return Result.fromOption(
      Option.map(subcommand, (written) => {
        return {
          command,
          subcommand: written,
        };
      }),
      Function.constVoid,
    );
  });
};

/**
 * The Decision of `stash-safety` for a Bash call: the first refused stash command written that is judged.
 */
const stashDecision = (options: StashSafetyOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location) {
    const candidates = yield* Effect.filter(refusedStashes(options, gitCommands(call.command, start)), ({ command }) => {
      return judged(command);
    });

    return yield* Option.match(Array.head(candidates), {
      onNone: Function.constant(Effect.succeedNone),
      onSome: ({ command, subcommand }) => {
        return Effect.map(stackReading(command.location), (reading) => {
          return refusal(stashReason(subcommand, reading), stashFix(subcommand));
        });
      },
    });
  });
};

/**
 * The rule of `stash-safety` for the given options, on the git reads of its context.
 */
export const stashSafetyRule = (options: StashSafetyOptions) => {
  return bashRule(stashDecision(options));
};
