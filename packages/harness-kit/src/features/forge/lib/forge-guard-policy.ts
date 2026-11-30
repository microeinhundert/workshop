import { LookupTable } from '@studio/effect-kit';
import type { Location } from '@studio/shell-syntax';
import { Array, Duration, Effect, Match, Option, Schema } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { classifyWords } from '#src/features/forge/lib/command-classification.ts';
import { type CommandKind, CommandKindSchema } from '#src/features/forge/model/forge-records.ts';
import { bashRule, refusal } from '#src/features/git/lib/bash-guard.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * The kinds of `CommandKindSchema` that give a verdict on a pull request: `approve` and `merge`.
 */
const VerdictKindSchema = CommandKindSchema.pick(['approve', 'merge']);

/**
 * The options of `forge-guard`: `refuse`, the verdicts no agent may give (`merge` and `approve` unless a configuration
 * names fewer), and `unreadable`: `refuse` (the default) refuses a forge command whose effect cannot be read, `allow`
 * lets it run. Scope it to a stack with the entry's `stack`.
 */
export const ForgeGuardOptionsSchema = Schema.Struct({
  refuse: Schema.Array(VerdictKindSchema).pipe(Schema.withDecodingDefaultKey(Effect.succeed(VerdictKindSchema.literals))),
  unreadable: Schema.Literals(['allow', 'refuse']).pipe(Schema.withDecodingDefaultKey(Effect.succeed('refuse'))),
});

/**
 * The decoded options of `forge-guard`.
 */
type ForgeGuardOptions = typeof ForgeGuardOptionsSchema.Type;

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
    Match.orElse(() => {
      return Array.some(options.refuse, (refused) => {
        return refused === kind;
      });
    }),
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
        return refusal(`Blocked by the forge guard: this command would ${LookupTable.get(DOES, kind)}, which only a person does here.`, 'Leave the merge or approval to a person: say in your answer that the pull request is ready for them.');
      },
    );
  });
};

/**
 * The rule of `forge-guard` for the given options, on the `Forge` of its context (GitHub's CLI when none is given).
 */
export const forgeGuardRule = (options: ForgeGuardOptions) => {
  return bashRule(['PreToolUse'], forgeGuardDecision(options));
};

/**
 * `forge-guard` (P8): refuses a command that merges or approves a pull request, as the forge's `classify_command`
 * reads it, and one whose effect it cannot read; an entry's `stack` keeps it to one stack, such as a GitOps repository.
 */
export const FORGE_GUARD_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: forgeGuardRule,
  name: PolicyConstructorNameSchema.make('forge-guard'),
  options: ForgeGuardOptionsSchema,
  timeout: Duration.seconds(5),
});
