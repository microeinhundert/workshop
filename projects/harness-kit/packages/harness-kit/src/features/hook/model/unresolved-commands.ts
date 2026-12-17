// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Effect, Function, Option, pipe, Predicate, Result, Schema } from 'effect';

import { type HookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { mergedUnresolved, type UnresolvedItems, unresolvedQuestionText } from '#src/features/hook/model/unresolved-question.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';

/**
 * What the kit does with a Bash call a guard cannot resolve: `ask` the user (the default), or `allow` it, which drops
 * only the guards' questions about what they could not resolve and leaves the call to Claude Code's own permission
 * rules.
 */
export const UnresolvedModeSchema = Schema.Literals(['ask', 'allow']).annotate({
  description: "What the kit does with a Bash call a guard cannot resolve: `ask` the user (the default), or `allow` it, which drops only the guards' questions and leaves the call to Claude Code's own permission rules.",
  examples: ['ask'],
});

/**
 * What the kit does with a Bash call a guard cannot resolve.
 */
export type UnresolvedMode = typeof UnresolvedModeSchema.Type;

/**
 * The `unresolvedCommands` key of a configuration: the mode, and the log every Bash call a guard could not resolve or a
 * Policy refused is appended to, as one JSON line each.
 */
export const UnresolvedCommandsSchema = Schema.Struct({
  log: Schema.Struct({
    file: Schema.NonEmptyString.annotate({
      description: "The file the log is appended to, relative to the configuration's folder or absolute.",
      examples: ['.harness/unresolved-commands.jsonl'],
    }),
  })
    .annotate({
      description: 'Where every Bash call a guard could not resolve, or a Policy refused, is logged as one JSON line; none when unset.',
    })
    .pipe(Schema.optionalKey),
  mode: UnresolvedModeSchema.pipe(Schema.optionalKey),
});

/**
 * The `unresolvedCommands` key as a configuration writes it.
 */
export type UnresolvedCommands = typeof UnresolvedCommandsSchema.Type;

/**
 * The settings of `unresolvedCommands` one configuration file writes, each none when it leaves it unset; the log as an
 * absolute path.
 */
export interface WrittenUnresolved {
  readonly log: Option.Option<string>;
  readonly mode: Option.Option<UnresolvedMode>;
}

/**
 * The settings of `unresolvedCommands` a hook call runs under: the mode, and the absolute path of the log, if any.
 */
export interface UnresolvedSettings {
  readonly log: Option.Option<string>;
  readonly mode: UnresolvedMode;
}

/**
 * The settings of a configuration that leaves `unresolvedCommands` unset: ask, and log nothing.
 */
export const DEFAULT_UNRESOLVED: UnresolvedSettings = {
  log: Option.none(),
  mode: 'ask',
};

/**
 * The settings of `unresolvedCommands` a configuration runs under, from what its `extend` chain wrote.
 */
export const unresolvedSettings = (written: WrittenUnresolved): UnresolvedSettings => {
  return {
    log: written.log,
    mode: Option.getOrElse(written.mode, Function.constant(DEFAULT_UNRESOLVED.mode)),
  };
};

/**
 * Each way the local `unresolvedCommands` loosens the extended configuration's: `allow` where the extended one asks
 * (an unset mode asks), or a log moved to another file. A log the extended configuration lacks tightens it, and a log
 * left unset inherits the extended one, so a log cannot be removed.
 */
export const unresolvedLoosenings = (central: WrittenUnresolved, local: WrittenUnresolved): readonly string[] => {
  const centralMode = unresolvedSettings(central).mode;

  const opened = Option.exists(local.mode, (mode) => {
    return mode === 'allow' && centralMode === 'ask';
  });

  const moved = Option.flatMap(Option.all([central.log, local.log]), ([from, to]) => {
    if (from === to) {
      return Option.none();
    }

    return Option.some(`moves the log of unresolved commands from ${from} to ${to}`);
  });

  return [...(opened ? ['lets the commands the guards cannot resolve through without asking (`unresolvedCommands.mode: allow`)'] : []), ...Option.toArray(moved)];
};

/**
 * Whether a Decision is a guard's question about what it could not resolve.
 */
const isUnresolvedAsk = (decision: Decision) => {
  return Predicate.isTagged(decision, 'Ask') && Predicate.isNotUndefined(decision.unresolved);
};

/**
 * The Decisions of a hook call as the mode handles them, in their order: under `allow` the guards' questions about what
 * they could not resolve become consent, and everything else stays.
 */
export const handledDecisions = (mode: UnresolvedMode, decisions: readonly Decision[]): readonly Decision[] => {
  if (mode !== 'allow') {
    return decisions;
  }

  return Array.map(decisions, (decision) => {
    if (!isUnresolvedAsk(decision)) {
      return decision;
    }

    return DecisionSchema.cases.Allow.make({});
  });
};

/**
 * One line of the log of unresolved commands.
 */
export const UnresolvedEntrySchema = Schema.Struct({
  agentType: Schema.String.pipe(Schema.optionalKey),
  command: Schema.String,
  cwd: Schema.String,
  mode: UnresolvedModeSchema,
  outcome: Schema.Literals(['asked', 'allowed', 'denied']),
  policies: Schema.Array(Schema.String),
  reason: Schema.String,
  sessionId: SessionIdSchema,
  time: Schema.String,
  unresolved: Schema.Array(Schema.String),
});

/**
 * One line of the log of unresolved commands.
 */
export type UnresolvedEntry = typeof UnresolvedEntrySchema.Type;

/**
 * How a hook call handles the Bash calls the guards cannot resolve: the mode it answers them under, and where it
 * records the log entry of such a call or a refused one.
 */
export interface UnresolvedHandling {
  readonly mode: UnresolvedMode;
  /**
   * Records the log entry of a call; reports its own failures and never fails.
   */
  readonly record: (entry: UnresolvedEntry) => Effect.Effect<void>;
}

/**
 * The handling of a hook call that runs under no configuration of `unresolvedCommands`: ask, and record nothing.
 */
export const UNLOGGED_ASK: UnresolvedHandling = {
  mode: 'ask',
  record: Function.constant(Effect.void),
};

/**
 * What one Policy decided for the call.
 */
export interface DecidedBy {
  readonly decision: Decision;
  readonly policy: PolicyId;
}

/**
 * What the log entry of a hook call is built from: the call, the mode, what each Policy decided before the mode handled
 * it, the Verdict answered and the time, as an ISO string.
 */
interface EntryFacts {
  readonly input: HookInput;
  readonly mode: UnresolvedMode;
  readonly outcomes: readonly DecidedBy[];
  readonly time: string;
  readonly verdict: Verdict;
}

/**
 * The command of a Bash call before it runs; none for any other call.
 */
const bashCommand = (input: HookInput) => {
  return pipe(
    Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse'])),
    Option.filter((call) => {
      return call.toolName === 'Bash';
    }),
    Option.flatMap((call) => {
      return call.toolInput.command;
    }),
  );
};

/**
 * What the Verdict did with the call: refused it, asked the user, or let it through.
 */
const outcomeOf = (verdict: Verdict): UnresolvedEntry['outcome'] => {
  if (Option.isSome(verdict.denial)) {
    return 'denied';
  }

  if (Option.isSome(verdict.question)) {
    return 'asked';
  }

  return 'allowed';
};

/**
 * What the guards that asked could not resolve, merged into one question's items; none when no guard asked about it.
 */
const mergedOf = (flagged: readonly DecidedBy[]) => {
  const unresolved: readonly UnresolvedItems[] = Array.filterMap(flagged, ({ decision }) => {
    if (!Predicate.isTagged(decision, 'Ask') || Predicate.isUndefined(decision.unresolved)) {
      return Result.failVoid;
    }

    return Result.succeed(decision.unresolved);
  });

  return Option.map(Option.liftPredicate(unresolved, Array.isReadonlyArrayNonEmpty), mergedUnresolved);
};

/**
 * Why the call was answered as it was: the refusal, the question, or for a call the mode let through the question it
 * would have asked.
 */
const reasonOf = (verdict: Verdict, merged: Option.Option<UnresolvedItems>) => {
  return pipe(
    verdict.denial,
    Option.orElse(() => {
      return verdict.question;
    }),
    Option.orElse(() => {
      return Option.map(merged, unresolvedQuestionText);
    }),
    Option.getOrElse(Function.constant('')),
  );
};

/**
 * The entry's `agentType`, present only for a call a subagent made.
 */
const agentTypeField = (input: HookInput) => {
  return Option.match(input.agentType, {
    onNone: Function.constant({}),
    onSome: (agentType) => {
      return {
        agentType,
      };
    },
  });
};

/**
 * The log entry of a hook call: for a Bash call a guard could not resolve or a Policy refused, what was decided, by
 * whom and why; none for any other call. A call the mode let through gives the question it would have asked as its
 * reason.
 */
export const unresolvedEntry = ({ input, mode, outcomes, time, verdict }: EntryFacts): Option.Option<UnresolvedEntry> => {
  const flagged = Array.filter(outcomes, ({ decision }) => {
    return isUnresolvedAsk(decision) || Predicate.isTagged(decision, 'Deny');
  });

  if (!Array.isReadonlyArrayNonEmpty(flagged)) {
    return Option.none();
  }

  const merged = mergedOf(flagged);

  return Option.map(bashCommand(input), (command): UnresolvedEntry => {
    return {
      ...agentTypeField(input),
      command,
      cwd: input.cwd,
      mode,
      outcome: outcomeOf(verdict),
      policies: Array.map(flagged, ({ policy }) => {
        return policy;
      }),
      reason: reasonOf(verdict, merged),
      sessionId: input.sessionId,
      time,
      unresolved: Option.match(merged, {
        onNone: Function.constant([]),
        onSome: ({ items }) => {
          return items;
        },
      }),
    };
  });
};
