import { assert, describe, it } from '@effect/vitest';
import { Option, Tuple } from 'effect';

import type { Settlement } from '#src/features/run/lib/case-settlement.ts';
import { caseResult } from '#src/features/run/model/case-result.ts';
import { PLANNED_CASE } from '#tests/helpers/planned-cases.ts';

/**
 * What the browser kept of a run; the manifest names the saved files instead.
 */
const OUTCOME = {
  failure: Option.none<string>(),
  screenshot: Option.none<string>(),
  trace: Option.some('/artifacts/trace.zip'),
};

/**
 * A case that passed.
 */
const PASSED: Settlement = {
  explanation: Option.none(),
  outcome: OUTCOME,
  verdict: 'passed',
};

/**
 * The files saved for a case with a trace and no screenshot.
 */
const TRACED = {
  screenshot: Option.none<string>(),
  trace: Option.some('case.zip'),
};

describe('Case result', () => {
  it("states what the case tested, in the plan's own words", () => {
    const result = caseResult(
      {
        ...PLANNED_CASE,
      },
      PASSED,
      TRACED,
    );

    assert.deepStrictEqual(
      {
        id: result.id,
        startPath: result.startPath,
        steps: result.steps,
        userStory: result.userStory,
      },
      {
        id: PLANNED_CASE.id,
        startPath: PLANNED_CASE.startPath,
        steps: PLANNED_CASE.steps,
        userStory: PLANNED_CASE.userStory,
      },
    );
  });

  it('names the saved trace of a passed case and explains nothing', () => {
    const result = caseResult(PLANNED_CASE, PASSED, TRACED);

    assert.deepStrictEqual(
      {
        explanation: result.explanation,
        trace: result.trace,
        verdict: result.verdict,
      },
      {
        explanation: Option.none(),
        trace: Option.some('case.zip'),
        verdict: 'passed',
      },
    );
  });

  it.each(
    Tuple.make(
      {
        verdict: 'failed',
      },
      {
        verdict: 'inconclusive',
      },
    ),
  )('carries the explanation and the saved screenshot of a $verdict case', ({ verdict }) => {
    const settlement: Settlement = {
      explanation: Option.some('The library was empty.'),
      outcome: OUTCOME,
      verdict,
    };

    const result = caseResult(PLANNED_CASE, settlement, {
      screenshot: Option.some('case.png'),
      trace: Option.some('case.zip'),
    });

    assert.deepStrictEqual(
      {
        explanation: result.explanation,
        screenshot: result.screenshot,
        verdict: result.verdict,
      },
      {
        explanation: Option.some('The library was empty.'),
        screenshot: Option.some('case.png'),
        verdict,
      },
    );
  });
});
