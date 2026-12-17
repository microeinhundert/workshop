import { Effect, Match, Option, Result } from 'effect';

import type { CaseAuthor, Judgement } from '#src/features/authoring/model/case-author.ts';
import type { ClaudeUnavailable } from '#src/features/claude/model/claude-failures.ts';
import type { Verdict } from '#src/features/results/model/manifest.ts';
import type { SpecOutcome } from '#src/features/run/model/spec-outcome.ts';
import type { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * How often a spec that was at fault is repaired before its case counts as inconclusive.
 */
export const MAX_REPAIRS = 2;

/**
 * How a case ended: its verdict, the explanation of a verdict other than `passed`, and what the last run of its spec
 * produced.
 */
export interface Settlement {
  readonly explanation: Option.Option<string>;
  readonly outcome: SpecOutcome;
  readonly verdict: Verdict;
}

/**
 * Runs a spec in the browser and returns its outcome; a failing spec is an outcome.
 */
type RunSpec<Failure, Requirements> = (spec: string) => Effect.Effect<SpecOutcome, Failure, Requirements>;

/**
 * Who settles a case: the author of its spec and the browser that runs it.
 */
interface Parties<Failure, Requirements> {
  readonly author: CaseAuthor;
  readonly run: RunSpec<Failure, Requirements>;
}

/**
 * What the explanation of an inconclusive case says before the author's last finding.
 */
const STILL_BROKEN = `The spec still failed after ${MAX_REPAIRS} repairs, so the case says nothing about the app.`;

/**
 * The outcome of a case whose spec never ran: no failure, screenshot or trace.
 */
const NOT_RUN: SpecOutcome = {
  failure: Option.none(),
  screenshot: Option.none(),
  trace: Option.none(),
};

/**
 * Settles a case as inconclusive when its author could not do its part (Claude failed to answer, or a spec could not
 * be saved): the case says nothing about the app, and the run goes on with the next case. Claude being unavailable
 * stops the run instead, since every case after it would fail alike.
 */
const authorFailed = (context: string, outcome: SpecOutcome) => {
  return (failure: ClaudeUnavailable | ToolFailed): Effect.Effect<Settlement, ClaudeUnavailable> => {
    return Match.value(failure).pipe(
      Match.tagsExhaustive({
        ClaudeUnavailable: (unavailable) => {
          return Effect.fail(unavailable);
        },
        ToolFailed: ({ message }) => {
          return Effect.succeed<Settlement>({
            explanation: Option.some(`${context}: ${message}`),
            outcome,
            verdict: 'inconclusive',
          });
        },
      }),
    );
  };
};

/**
 * Settles a case on the author's last judgement of a failed run: `failed` when the app is at fault, `inconclusive`
 * when the spec still is and no repair is left.
 */
const settledBy = (judgement: Judgement, outcome: SpecOutcome): Settlement => {
  return Match.value(judgement).pipe(
    Match.discriminatorsExhaustive('fault')({
      app: ({ explanation }): Settlement => {
        return {
          explanation: Option.some(explanation),
          outcome,
          verdict: 'failed',
        };
      },
      spec: ({ explanation }): Settlement => {
        return {
          explanation: Option.some(`${STILL_BROKEN} ${explanation}`),
          outcome,
          verdict: 'inconclusive',
        };
      },
    }),
  );
};

/**
 * Runs one spec and settles the case when it can be settled: a passing run is `passed`; a failure the author blames
 * on the app is `failed`; a failure of the spec is `inconclusive` once no repair is left. Otherwise the repaired spec
 * runs with one repair less.
 */
const attempt = Effect.fnUntraced(function* <Failure, Requirements>(parties: Parties<Failure, Requirements>, spec: string, repairsLeft: number): Effect.fn.Return<Settlement, ClaudeUnavailable | Failure, Requirements> {
  const outcome = yield* parties.run(spec);

  if (Option.isNone(outcome.failure)) {
    return {
      explanation: Option.none(),
      outcome,
      verdict: 'passed',
    };
  }

  const judged = yield* Effect.result(parties.author.judge(spec, outcome, outcome.failure.value));

  if (Result.isFailure(judged)) {
    return yield* authorFailed('The failed run could not be judged', outcome)(judged.failure);
  }

  if (judged.success.fault === 'app' || repairsLeft === 0) {
    return settledBy(judged.success, outcome);
  }

  return yield* attempt(parties, judged.success.repairedSpec, repairsLeft - 1);
});

/**
 * Settles one case: its author's first spec runs, and every failure is judged by the author. The app's fault ends
 * the case as `failed` with the author's explanation; a faulty spec is repaired and run again, at most
 * `MAX_REPAIRS` times, after which the case is `inconclusive`. A case whose author fails to write or judge a spec is
 * `inconclusive` too, with the reason; only a failure to run a spec (the start command, the browser) and Claude
 * being unavailable fail the settlement.
 */
export const settleCase = <Failure, Requirements>(author: CaseAuthor, run: RunSpec<Failure, Requirements>) => {
  return Effect.matchEffect(author.firstSpec, {
    onFailure: authorFailed('The spec could not be written', NOT_RUN),
    onSuccess: (spec) => {
      return attempt(
        {
          author,
          run,
        },
        spec,
        MAX_REPAIRS,
      );
    },
  });
};
