import { Effect, Option } from 'effect';

import { CaseSpecs, type SpecRun } from '#src/features/run/api/spec-run.ts';
import type { SpecOutcome } from '#src/features/run/model/spec-outcome.ts';

/**
 * The outcome of a spec that passed and kept nothing.
 */
export const PASSED: SpecOutcome = {
  failure: Option.none(),
  screenshot: Option.none(),
  trace: Option.none(),
};

/**
 * The outcome of a spec that failed for the given reason and kept nothing.
 */
export const failedFor = (reason: string): SpecOutcome => {
  return {
    ...PASSED,
    failure: Option.some(reason),
  };
};

/**
 * Specs that run no browser: each run answers with what `answer` gives for it.
 */
export const caseSpecsStub = (answer: (run: SpecRun) => SpecOutcome) => {
  return CaseSpecs.of({
    run: (run) => {
      return Effect.succeed(answer(run));
    },
  });
};
