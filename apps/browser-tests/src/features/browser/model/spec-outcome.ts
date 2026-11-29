import { stripVTControlCharacters } from 'node:util';

import { Array, Option } from 'effect';

import type { ReportedRun, TestResult } from '#src/features/browser/model/playwright-report.ts';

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
 * Why a failed test run failed, in Playwright's words without its terminal colors.
 */
const failureMessage = (result: TestResult) => {
  return withoutTerminalColors(result.error?.message ?? UNEXPLAINED_FAILURE);
};

/**
 * Why a spec that ran no test did not: the errors Playwright reported, such as a file that does not load, or that it
 * holds no test.
 */
const noTestsRun = (errors: readonly string[]) => {
  if (Array.isReadonlyArrayNonEmpty(errors)) {
    return `The spec could not load: ${withoutTerminalColors(Array.join(errors, '\n'))}`;
  }

  return NO_TESTS;
};

/**
 * Why the spec did not pass, or none when it ran at least one test and no run failed; a skipped run does not fail it.
 */
const failureOf = ({ errors, results }: ReportedRun) => {
  if (Array.isReadonlyArrayEmpty(results)) {
    return Option.some(noTestsRun(errors));
  }

  const failed = Array.findFirst(results, (result) => {
    return result.status !== 'passed' && result.status !== 'skipped';
  });

  return Option.map(failed, failureMessage);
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
