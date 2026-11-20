import { Option } from 'effect';

import type { SpecOutcome } from '#src/browser/spec-outcome.ts';
import type { TestCase } from '#src/cases/test-case.ts';
import type { CaseResult } from '#src/results/manifest.ts';
import type { CaseFiles } from '#src/run/case-files.ts';

/**
 * The manifest entry of a case: what was tested, as the case states it, with the verdict of its spec, the reason of
 * a failure and the files saved for it.
 */
export const caseResult = (testCase: TestCase, outcome: SpecOutcome, files: CaseFiles): CaseResult => {
  return {
    explanation: outcome.failure,
    id: testCase.id,
    screenshot: files.screenshot,
    seededState: testCase.seededState,
    steps: testCase.steps,
    userStory: testCase.userStory,
    usesOneOffBuilder: testCase.usesOneOffBuilder,
    verdict: Option.isNone(outcome.failure) ? 'passed' : 'failed',
    video: files.video,
  };
};
