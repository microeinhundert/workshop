import { stripVTControlCharacters } from 'node:util';

import { Array, Option } from 'effect';

import type { TestResult } from '#src/browser/playwright-report.ts';

/**
 * What the failure of a spec is reported as when Playwright gives no message.
 */
const UNEXPLAINED_FAILURE = 'The spec failed without a message.';

/**
 * What a spec without any test is reported as.
 */
const NO_TESTS = 'The spec ran no test.';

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
  return stripVTControlCharacters(result.error?.message ?? UNEXPLAINED_FAILURE);
};

/**
 * Why the spec did not pass, or none when it ran at least one test and every run passed.
 */
const failureOf = (results: readonly TestResult[]) => {
  if (Array.isReadonlyArrayEmpty(results)) {
    return Option.some(NO_TESTS);
  }

  const failed = Array.findFirst(results, (result) => {
    return result.status !== 'passed';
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
export const specOutcome = (results: readonly TestResult[]): SpecOutcome => {
  return { failure: failureOf(results), screenshot: attachedFile(results, 'screenshot'), video: attachedFile(results, 'video') };
};
