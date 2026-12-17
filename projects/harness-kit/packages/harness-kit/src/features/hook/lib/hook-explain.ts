import { Array, Console, Duration, Effect, Function, Match, Option, pipe, Predicate, Result, Tuple } from 'effect';

import { invalidInput, payloadEnvelope, payloadText } from '#src/features/hook/lib/hook-answer.ts';
import { decideEach, type PolicyOutcome } from '#src/features/hook/lib/hook-dispatch.ts';
import { handledVerdict } from '#src/features/hook/lib/unresolved-recording.ts';
import { encodeAnswer } from '#src/features/hook/model/claude-code/hook-answer-codec.ts';
import { decodeHookInput, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import { appliesTo, type Policy } from '#src/features/hook/model/policy.ts';
import type { UnresolvedMode } from '#src/features/hook/model/unresolved-commands.ts';

/**
 * The Policies `explain` runs for a call: the configured ones, which it lists, and the kit's own (`touches`), which run
 * after them as in a hook but which it leaves out of what it prints, since no configuration names them and they never
 * object; and the mode the configuration answers the commands the guards cannot resolve with (`ask` when unset).
 */
export interface ExplainedPolicies<Requirements = never> {
  readonly configured: readonly Policy<Requirements>[];
  readonly internal: readonly Policy<Requirements>[];
  readonly mode?: UnresolvedMode;
}

/**
 * The call a payload on standard input describes; fails with `HookInputInvalid` when it cannot be read.
 */
const explainedInput = Effect.gen(function* () {
  const text = yield* payloadText;
  yield* payloadEnvelope(text);

  return yield* decodeHookInput(text).pipe(
    Effect.mapError((failure) => {
      return invalidInput(failure.message);
    }),
  );
});

/**
 * The call's event, its tool when it has one, and its session.
 */
const callLine = (input: HookInput) => {
  const tool = pipe(
    Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse', 'PreToolUse'])),
    Option.match({
      onNone: Function.constant(''),
      onSome: (call) => {
        return ` of ${call.toolName}`;
      },
    }),
  );

  return `${input._tag}${tool} in session ${input.sessionId}`;
};

/**
 * A refusal as the agent reads it.
 */
const refusal = (decision: { readonly fix: string; readonly reason: string }) => {
  return `${decision.reason}\nFix: ${decision.fix}`;
};

/**
 * What a Decision does, and what it says, if anything.
 */
interface DecisionText {
  readonly said: Option.Option<string>;
  readonly verb: string;
}

/**
 * What a Decision does and says.
 */
const decisionText = Match.typeTags<Decision, DecisionText>()({
  Allow: Function.constant({
    said: Option.none(),
    verb: 'allows',
  }),
  Ask: (ask) => {
    return {
      said: Option.some(ask.reason),
      verb: 'asks',
    };
  },
  BlockStop: (block) => {
    return {
      said: Option.some(refusal(block)),
      verb: 'blocks the stop',
    };
  },
  Context: (context) => {
    return {
      said: Option.some(context.text),
      verb: 'adds context',
    };
  },
  Deny: (deny) => {
    return {
      said: Option.some(refusal(deny)),
      verb: 'denies',
    };
  },
});

/**
 * One Policy's outcome: what it decided, how long it took, and what it said.
 */
const outcomeLine = (outcome: PolicyOutcome) => {
  const { said, verb } = decisionText(outcome.decision);

  const text = Option.match(said, {
    onNone: Function.constant(''),
    onSome: (words) => {
      return `: ${words}`;
    },
  });

  return `- ${outcome.policy} ${verb} (${Duration.toMillis(outcome.duration)} ms)${text}`;
};

/**
 * The Policies that do not run for the call, if any.
 */
const notRunLines = <Requirements>(policies: readonly Policy<Requirements>[], input: HookInput) => {
  const ids = Array.filterMap(policies, (policy) => {
    if (appliesTo(policy, input)) {
      return Result.failVoid;
    }

    return Result.succeed(policy.id);
  });

  return Array.match(ids, {
    onEmpty: Function.constant([]),
    onNonEmpty: (names) => {
      return [`Not run: ${Array.join(names, ', ')}`];
    },
  });
};

/**
 * Why each Policy limited to project kinds (`projectKind`) that runs for the call ran or was skipped by its kind; none
 * for a Policy without one.
 */
const kindLines = <Requirements>(policies: readonly Policy<Requirements>[], input: HookInput) => {
  const checks = Array.filterMap(policies, (policy) => {
    return pipe(
      Option.fromUndefinedOr(policy.projectKindCheck),
      Option.filter(Function.constant(appliesTo(policy, input))),
      Option.map((check) => {
        return Tuple.make(policy.id, check);
      }),
      Result.fromOption(Function.constVoid),
    );
  });

  return Effect.forEach(
    checks,
    ([id, check]) => {
      return Effect.match(check(input), {
        onFailure: (error) => {
          return `Project kind: ${id} could not be checked, so its fail mode answers: ${error.message}`;
        },
        onSuccess: (checked) => {
          return `Project kind: ${id} ${checked.runs ? 'ran' : 'skipped'}: ${checked.note}`;
        },
      });
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * What the mode let through without asking: the parts of the command the guards could not resolve, when `allow` turned
 * their questions into consent; none under `ask`.
 */
const unresolvedLines = (mode: UnresolvedMode, outcomes: readonly PolicyOutcome[]) => {
  const items = Array.flatMap(outcomes, ({ decision }) => {
    if (mode !== 'allow' || !Predicate.isTagged(decision, 'Ask') || Predicate.isUndefined(decision.unresolved)) {
      return [];
    }

    return decision.unresolved.items;
  });

  return Array.match(Array.dedupe(items), {
    onEmpty: Function.constant([]),
    onNonEmpty: (parts) => {
      return [`Unresolved: allowed by \`unresolvedCommands.mode\`, so the hook does not ask about ${Array.join(parts, ', ')}`];
    },
  });
};

/**
 * What the hook answers for the merged Decisions, as the mode handles them: its exit code and what it writes.
 */
const answerLine = (input: HookInput, mode: UnresolvedMode, outcomes: readonly PolicyOutcome[]) => {
  const verdict = handledVerdict(mode, outcomes);

  return encodeAnswer(input._tag, verdict).pipe(
    Effect.match({
      onFailure: (refused) => {
        return `The hook exits with 2 and writes to standard error:\n${refused.message}`;
      },
      onSuccess: Option.match({
        onNone: Function.constant('The hook exits with 0 and writes nothing.'),
        onSome: (printed) => {
          return `The hook exits with 0 and writes to standard output:\n${printed}`;
        },
      }),
    }),
  );
};

/**
 * Explains what the hook would answer the call whose payload is on standard input: prints each configured Policy that
 * runs with its Decision and timing, the configured Policies that do not run, and the merged answer with its exit code.
 * It runs every Policy as the hook does, the kit's internal ones after the configured ones, so give it Policies whose
 * state writes go nowhere; it answers nothing itself, lists no internal Policy, says what the mode of unresolved
 * commands let through, and writes no log of unresolved commands.
 */
export const explainHook = Effect.fn('explainHook')(function* <Requirements>({ configured, internal, mode = 'ask' }: ExplainedPolicies<Requirements>) {
  const input = yield* explainedInput;
  const outcomes = yield* decideEach([...configured, ...internal], input);
  const answer = yield* answerLine(input, mode, outcomes);

  const shown = Array.filter(outcomes, (outcome) => {
    return Array.some(configured, (policy) => {
      return policy.id === outcome.policy;
    });
  });

  const kinds = yield* kindLines(configured, input);
  const lines = [callLine(input), ...Array.map(shown, outcomeLine), ...kinds, ...notRunLines(configured, input), ...unresolvedLines(mode, outcomes), answer];

  yield* Effect.forEach(
    lines,
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
