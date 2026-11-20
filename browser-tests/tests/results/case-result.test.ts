import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { FIXED_CASE } from '#src/cases/fixed-case.ts';
import { caseResult } from '#src/results/case-result.ts';

/**
 * The files saved for a case with a recording and no screenshot.
 */
const RECORDED = { screenshot: Option.none<string>(), video: Option.some('case.mp4') };

describe('Case result', () => {
  it("states what the case tested, in the case's own words", () => {
    const result = caseResult(FIXED_CASE, { failure: Option.none(), screenshot: Option.none(), video: Option.none() }, RECORDED);

    assert.deepStrictEqual(
      { id: result.id, seededState: result.seededState, steps: result.steps, userStory: result.userStory },
      { id: FIXED_CASE.id, seededState: FIXED_CASE.seededState, steps: FIXED_CASE.steps, userStory: FIXED_CASE.userStory },
    );
  });

  it('passes a case whose spec passed, with its saved recording', () => {
    const result = caseResult(FIXED_CASE, { failure: Option.none(), screenshot: Option.none(), video: Option.some('/artifacts/video.webm') }, RECORDED);

    assert.deepStrictEqual({ explanation: result.explanation, verdict: result.verdict, video: result.video }, { explanation: Option.none(), verdict: 'passed', video: Option.some('case.mp4') });
  });

  it('fails a case whose spec failed, with the reason and the saved screenshot', () => {
    const files = { screenshot: Option.some('case.png'), video: Option.some('case.mp4') };

    const result = caseResult(FIXED_CASE, { failure: Option.some('The gallery was empty.'), screenshot: Option.some('/artifacts/failed.png'), video: Option.none() }, files);

    assert.deepStrictEqual(
      { explanation: result.explanation, screenshot: result.screenshot, verdict: result.verdict },
      { explanation: Option.some('The gallery was empty.'), screenshot: Option.some('case.png'), verdict: 'failed' },
    );
  });
});
