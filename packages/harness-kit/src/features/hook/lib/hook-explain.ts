import { Array, Console, Duration, Effect, Function, Match, Option, pipe, Result } from 'effect';

import { invalidInput, payloadEnvelope, payloadText } from '#src/features/hook/lib/hook-answer.ts';
import { decideEach, type PolicyOutcome } from '#src/features/hook/lib/hook-dispatch.ts';
import { encodeAnswer } from '#src/features/hook/model/claude-code/hook-answer-codec.ts';
import { decodeHookInput, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import { appliesTo, type Policy } from '#src/features/hook/model/policy.ts';
import { mergeDecisions } from '#src/features/hook/model/verdict.ts';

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

  return `${input.event}${tool} in session ${input.sessionId}`;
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
 * What the hook answers for the merged Decisions: its exit code and what it writes.
 */
const answerLine = (input: HookInput, outcomes: readonly PolicyOutcome[]) => {
  const verdict = mergeDecisions(
    Array.map(outcomes, (outcome) => {
      return outcome.decision;
    }),
  );

  return encodeAnswer(input.event, verdict).pipe(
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
 * Explains what the hook would answer the call whose payload is on standard input: prints each Policy that runs with
 * its Decision and timing, the Policies that do not run, and the merged answer with its exit code. It runs the
 * Policies as the hook does, so give it Policies whose state writes go nowhere; it answers nothing itself.
 */
export const explainHook = Effect.fn('explainHook')(function* <Requirements>(policies: readonly Policy<Requirements>[]) {
  const input = yield* explainedInput;
  const outcomes = yield* decideEach(policies, input);
  const answer = yield* answerLine(input, outcomes);

  const lines = [callLine(input), ...Array.map(outcomes, outcomeLine), ...notRunLines(policies, input), answer];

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
