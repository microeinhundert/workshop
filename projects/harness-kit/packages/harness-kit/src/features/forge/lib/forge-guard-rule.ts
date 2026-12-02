import { LookupTable } from '@microeinhundert/effect-kit';
import type { Location } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Match, Option } from 'effect';

import { classifyWords } from '#src/features/forge/lib/command-classification.ts';
import type { ForgeGuardOptions } from '#src/features/forge/model/forge-guard.ts';
import type { CommandKind } from '#src/features/forge/model/forge-records.ts';
import { bashRule, refusal } from '#src/features/git/lib/bash-guard.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * What a refused command would do, by its kind.
 */
const DOES = LookupTable.make<CommandKind, string>({
  approve: 'approve a pull request',
  merge: 'merge a pull request',
  none: 'leave the forge alone',
  read: 'read the forge',
  unreadable: 'send the forge something the guard cannot read, which may merge or approve',
  write: 'write to the forge',
});

/**
 * Whether the guard refuses a command of the given kind.
 */
const refuses = (options: ForgeGuardOptions, kind: CommandKind) => {
  return Match.value(kind).pipe(
    Match.when('unreadable', () => {
      return options.unreadable === 'refuse';
    }),
    Match.whenOr('approve', 'merge', 'none', 'read', 'write', () => {
      return Array.some(options.refuse, (refused) => {
        return refused === kind;
      });
    }),
    Match.exhaustive,
  );
};

/**
 * The Decision of `forge-guard` for a Bash call: the first of its commands that gives a refused verdict.
 */
const forgeGuardDecision = (options: ForgeGuardOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location) {
    const kinds = yield* Effect.forEach(
      screenedCommands(call.command, start),
      ({ words }) => {
        return classifyWords(words);
      },
      {
        concurrency: 1,
      },
    );

    return Option.flatMap(
      Array.findFirst(kinds, (kind) => {
        return refuses(options, kind);
      }),
      (kind) => {
        return refusal(`Blocked by the forge guard: this command would ${DOES.get(kind)}, which only a person does here.`, 'Leave the merge or approval to a person: say in your answer that the pull request is ready for them.');
      },
    );
  });
};

/**
 * The rule of `forge-guard` for the given options, on the `Forge` of its context (GitHub's CLI when none is given).
 */
export const forgeGuardRule = (options: ForgeGuardOptions) => {
  return bashRule(forgeGuardDecision(options));
};
