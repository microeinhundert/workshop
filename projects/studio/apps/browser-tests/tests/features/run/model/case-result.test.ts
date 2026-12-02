import { assert, describe, it } from '@effect/vitest';
import { Option, Tuple } from 'effect';

import { FIXED_CASE } from '#src/features/authoring/model/fixed-case.ts';
import type { Settlement } from '#src/features/run/lib/case-settlement.ts';
import { caseResult } from '#src/features/run/model/case-result.ts';

/**
 * What the browser kept of a run; the manifest names the saved files instead.
 */
const OUTCOME = {
  failure: Option.none<string>(),
  screenshot: Option.none<string>(),
  video: Option.some('/artifacts/video.webm'),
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
 * The files saved for a case with a recording and no screenshot.
 */
const RECORDED = {
  screenshot: Option.none<string>(),
  video: Option.some('case.mp4'),
};

describe('Case result', () => {
  it("states what the case tested, in the plan's own words", () => {
    const result = caseResult(
      {
        ...FIXED_CASE,
        usesOneOffBuilder: true,
      },
      PASSED,
      RECORDED,
    );

    assert.deepStrictEqual(
      {
        id: result.id,
        seededState: result.seededState,
        steps: result.steps,
        userStory: result.userStory,
        usesOneOffBuilder: result.usesOneOffBuilder,
      },
      {
        id: FIXED_CASE.id,
        seededState: FIXED_CASE.seededState,
        steps: FIXED_CASE.steps,
        userStory: FIXED_CASE.userStory,
        usesOneOffBuilder: true,
      },
    );
  });

  it('names the saved recording of a passed case and explains nothing', () => {
    const result = caseResult(FIXED_CASE, PASSED, RECORDED);

    assert.deepStrictEqual(
      {
        explanation: result.explanation,
        verdict: result.verdict,
        video: result.video,
      },
      {
        explanation: Option.none(),
        verdict: 'passed',
        video: Option.some('case.mp4'),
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

    const result = caseResult(FIXED_CASE, settlement, {
      screenshot: Option.some('case.png'),
      video: Option.some('case.mp4'),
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
