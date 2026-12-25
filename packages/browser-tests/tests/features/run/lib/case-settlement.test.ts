import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { ToolFailed } from '@microeinhundert/effect-kit';
import { Array, Effect, Function, Match, Option, Ref } from 'effect';
import { AiError } from 'effect/ai';

import type { CaseAuthor, Judgement } from '#src/features/authoring/model/case-author.ts';
import { ClaudeUnavailable } from '#src/features/claude/model/claude-failures.ts';
import { settleCase } from '#src/features/run/lib/case-settlement.ts';
import type { SpecOutcome } from '#src/features/run/model/spec-outcome.ts';

/**
 * The outcome of a spec run that passed.
 */
const PASSED: SpecOutcome = {
  failure: Option.none(),
  screenshot: Option.none(),
  trace: Option.some('/artifacts/trace.zip'),
};

/**
 * The outcome of a spec run that failed.
 */
const FAILED: SpecOutcome = {
  failure: Option.some('locator not found'),
  screenshot: Option.some('/artifacts/failed.png'),
  trace: Option.some('/artifacts/trace.zip'),
};

/**
 * A browser in which exactly the given specs pass, trace every spec it ran.
 */
const browser = Effect.fnUntraced(function* (passing: readonly string[]) {
  const ran = yield* Ref.make<readonly string[]>([]);

  /**
   * Runs a spec: records it and passes it when it is one of the passing specs.
   */
  const run = (spec: string) => {
    return Effect.as(
      Ref.update(ran, (specs) => {
        return [...specs, spec];
      }),
      Array.contains(passing, spec) ? PASSED : FAILED,
    );
  };

  return {
    ran: Ref.get(ran),
    run,
  };
});

/**
 * An author whose first spec is `spec` and who judges every failure the same way; each repair of a spec appends
 * a `+` to its name.
 */
const author = (fault: Judgement['fault']): CaseAuthor => {
  return {
    firstSpec: Effect.succeed('spec'),
    judge: (spec) => {
      return Match.value(fault).pipe(
        Match.when('app', (app) => {
          return Effect.succeed<Judgement>({
            explanation: 'The library is empty although an image exists.',
            fault: app,
          });
        }),
        Match.when('spec', (blamed) => {
          return Effect.succeed<Judgement>({
            explanation: `The selector in ${spec} was wrong.`,
            fault: blamed,
            repairedSpec: `${spec}+`,
          });
        }),
        Match.exhaustive,
      );
    },
  };
};

/**
 * Claude's failure to answer, as the author reports it.
 */
const claudeFailing = Effect.failSync(() => {
  return ToolFailed.make({
    message: 'Claude did not complete its task: overloaded',
    output: '',
  });
});

/**
 * Claude refusing the API key, which every case after it would meet as well.
 */
const claudeUnavailable = () => {
  return ClaudeUnavailable.make({
    message: 'The API key is invalid.',
    reason: AiError.AuthenticationError.make({
      kind: 'InvalidKey',
    }),
  });
};

describe('Case settlement', () => {
  it.effect('passes a case whose first spec passes, without judging anything', () => {
    return Effect.gen(function* () {
      const { ran, run } = yield* browser(['spec']);

      const settlement = yield* settleCase(author('app'), run);

      assert.strictEqual(settlement.verdict, 'passed');
      assertNone(settlement.explanation);
      const specs = yield* ran;
      assert.deepStrictEqual(specs, ['spec']);
    });
  });

  it.effect('fails a case whose failure the author blames on the app, with the explanation, without a repair', () => {
    return Effect.gen(function* () {
      const { ran, run } = yield* browser([]);

      const settlement = yield* settleCase(author('app'), run);

      assert.strictEqual(settlement.verdict, 'failed');
      assertSome(settlement.explanation, 'The library is empty although an image exists.');
      const specs = yield* ran;
      assert.deepStrictEqual(specs, ['spec']);
    });
  });

  it.effect.each([
    {
      passing: 'spec+',
      ran: ['spec', 'spec+'],
      repairs: 'one repair',
    },
    {
      passing: 'spec++',
      ran: ['spec', 'spec+', 'spec++'],
      repairs: 'two repairs',
    },
  ])('passes a case whose spec works after $repairs', ({ passing, ran: expected }) => {
    return Effect.gen(function* () {
      const { ran, run } = yield* browser([passing]);

      const settlement = yield* settleCase(author('spec'), run);

      assert.strictEqual(settlement.verdict, 'passed');
      const specs = yield* ran;
      assert.deepStrictEqual(specs, expected);
    });
  });

  it.effect('leaves a case inconclusive after exactly two repairs of a spec that keeps failing', () => {
    return Effect.gen(function* () {
      const { ran, run } = yield* browser([]);

      const settlement = yield* settleCase(author('spec'), run);

      assert.strictEqual(settlement.verdict, 'inconclusive');
      const specs = yield* ran;
      assert.deepStrictEqual(specs, ['spec', 'spec+', 'spec++']);
      assertSome(settlement.explanation, 'The spec still failed after 2 repairs, so the case says nothing about the app. The selector in spec++ was wrong.');
    });
  });

  it.effect('keeps what the last run of the spec produced', () => {
    return Effect.gen(function* () {
      const { run } = yield* browser([]);

      const settlement = yield* settleCase(author('app'), run);

      assert.deepStrictEqual(settlement.outcome, FAILED);
    });
  });

  it.effect('leaves a case inconclusive, running nothing, when its author cannot write the first spec', () => {
    return Effect.gen(function* () {
      const { ran, run } = yield* browser([]);

      const settlement = yield* settleCase(
        {
          ...author('app'),
          firstSpec: claudeFailing,
        },
        run,
      );

      assert.strictEqual(settlement.verdict, 'inconclusive');
      assertSome(settlement.explanation, 'The spec could not be written: Claude did not complete its task: overloaded');
      const specs = yield* ran;
      assert.deepStrictEqual(specs, []);
    });
  });

  it.effect('leaves a case inconclusive, keeping its trace, when its author cannot judge a failed run', () => {
    return Effect.gen(function* () {
      const { run } = yield* browser([]);

      const settlement = yield* settleCase(
        {
          ...author('app'),
          judge: Function.constant(claudeFailing),
        },
        run,
      );

      assert.strictEqual(settlement.verdict, 'inconclusive');
      assertSome(settlement.explanation, 'The failed run could not be judged: Claude did not complete its task: overloaded');
      assert.deepStrictEqual(settlement.outcome, FAILED);
    });
  });

  it.effect('stops, instead of settling the case, when Claude is unavailable to write the first spec', () => {
    return Effect.gen(function* () {
      const { run } = yield* browser([]);

      const failure = yield* Effect.flip(
        settleCase(
          {
            ...author('app'),
            firstSpec: Effect.failSync(claudeUnavailable),
          },
          run,
        ),
      );

      deepStrictEqual(failure, claudeUnavailable());
    });
  });

  it.effect('stops, instead of settling the case, when Claude is unavailable to judge a failed run', () => {
    return Effect.gen(function* () {
      const { run } = yield* browser([]);

      const failure = yield* Effect.flip(
        settleCase(
          {
            ...author('app'),
            judge: () => {
              return Effect.failSync(claudeUnavailable);
            },
          },
          run,
        ),
      );

      deepStrictEqual(failure, claudeUnavailable());
    });
  });
});
