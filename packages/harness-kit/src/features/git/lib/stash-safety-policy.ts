import type { Location } from '@studio/shell-syntax';
import { Array, Duration, Effect, Function, Option, Result } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { bashRule, onLiveGit, refusal } from '#src/features/git/lib/bash-guard.ts';
import { isLinkedWorktree, isRepository, readLines, toplevel } from '#src/features/git/lib/git-facts.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { namesTarget, stashFix, stashReason, stashSubcommand, type StashSafetyOptions, StashSafetyOptionsSchema } from '#src/features/git/model/stash-safety.ts';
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
    worktree: Option.filter(top, () => {
      return linked;
    }),
  };
});

/**
 * Whether a stash command is judged: one that names its repository always, any other only where its folder lies in a
 * repository or cannot be placed.
 */
const judged = (command: GitCommand) => {
  return Option.match(command.location, {
    onNone: () => {
      return Effect.succeed(true);
    },
    onSome: (location) => {
      return namesTarget(command) ? Effect.succeed(true) : isRepository(location);
    },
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
      onNone: () => {
        return Effect.succeed(Option.none());
      },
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
  return bashRule(['PreToolUse'], stashDecision(options));
};

/**
 * `stash-safety` (P5): refuses the stash subcommands that drop entries (`pop`, `drop`, `clear`, `branch`), naming the
 * first written, the entries the shared stack holds and who shares it, and prescribing `git stash apply`.
 */
export const STASH_SAFETY_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: (options) => {
    return onLiveGit(stashSafetyRule(options));
  },
  name: PolicyConstructorNameSchema.make('stash-safety'),
  options: StashSafetyOptionsSchema,
  timeout: Duration.seconds(5),
});
