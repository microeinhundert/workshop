import { stripVTControlCharacters } from 'node:util';

import { Array, Function, Option, pipe } from 'effect';

import type { ReportedRun, ReportedStep, TestResult } from '#src/features/browser/model/playwright-report.ts';

/**
 * What the failure of a spec is reported as when Playwright gives no message.
 */
const UNEXPLAINED_FAILURE = 'The spec failed without a message.';

/**
 * What a spec without any test is reported as.
 */
const NO_TESTS = 'The spec ran no test.';

/**
 * A message Playwright colored for a terminal, as plain text.
 */
export const withoutTerminalColors = (message: string) => {
  return stripVTControlCharacters(message);
};

/**
 * The first file Playwright kept on disk under an attachment name.
 */
const attachedFile = (results: readonly TestResult[], name: string) => {
  const attachments = Array.flatMap(results, (result) => {
    return result.attachments;
  });

  return Array.findFirst(attachments, (attachment) => {
    return Option.filter(Option.fromUndefinedOr(attachment.path), () => {
      return attachment.name === name;
    });
  });
};

/**
 * The titles of the steps a failure ran through, from the outermost to the innermost step that ended with an error:
 * what a test was doing when it failed, or when it ran out of time, which Playwright's message does not say.
 */
const failedSteps = (steps: readonly ReportedStep[]): readonly string[] => {
  return Option.match(
    Array.findFirst(steps, (step) => {
      return Option.as(Option.fromUndefinedOr(step.error), step);
    }),
    {
      onNone: Function.constant([]),
      onSome: (step) => {
        return [step.title, ...failedSteps(step.steps ?? [])];
      },
    },
  );
};

/**
 * Why a failed test run failed, after the title of its test and the step it was in, in Playwright's words without its
 * terminal colors.
 */
const failureMessage = (result: TestResult) => {
  const steps = failedSteps(result.steps ?? []);
  const inStep = Array.isReadonlyArrayNonEmpty(steps) ? `, in the step "${Array.join(steps, ' > ')}"` : '';

  return `${result.title}${inStep}: ${withoutTerminalColors(result.error?.message ?? UNEXPLAINED_FAILURE)}`;
};

/**
 * Why a spec that ran no test did not: the errors Playwright reported, such as a file that does not load, or that it
 * holds no test.
 */
const noTestsRun = (errors: readonly string[], skipped: number) => {
  if (Array.isReadonlyArrayNonEmpty(errors)) {
    return `The spec could not load: ${withoutTerminalColors(Array.join(errors, '\n'))}`;
  }

  if (skipped > 0) {
    return `${NO_TESTS} Every run was skipped.`;
  }

  return NO_TESTS;
};

/**
 * Why the spec did not pass, or none when it ran at least one test and no run failed: every failed run, each with the
 * title of its test, one after the other. A skipped run is neither a pass nor a failure, so a spec whose runs were all
 * skipped ran no test.
 */
const failureOf = ({ errors, results }: ReportedRun) => {
  const ran = Array.filter(results, (result) => {
    return result.status !== 'skipped';
  });

  if (Array.isReadonlyArrayEmpty(ran)) {
    return Option.some(noTestsRun(errors, results.length));
  }

  const failed = Array.filter(ran, (result) => {
    return result.status !== 'passed';
  });

  if (Array.isReadonlyArrayEmpty(failed)) {
    return Option.none();
  }

  return Option.some(pipe(failed, Array.map(failureMessage), Array.join('\n\n')));
};

/**
 * What running a spec produced: why it failed, or none when it passed, and the files of the session.
 */
export interface SpecOutcome {
  readonly failure: Option.Option<string>;
  readonly screenshot: Option.Option<string>;
  readonly video: Option.Option<string>;
}

/**
 * What running a spec produced: why it failed, or none when it passed, the recording of the session, and the
 * screenshot Playwright takes of a failure.
 */
export const specOutcome = (run: ReportedRun): SpecOutcome => {
  return {
    failure: failureOf(run),
    screenshot: attachedFile(run.results, 'screenshot'),
    video: attachedFile(run.results, 'video'),
  };
};
