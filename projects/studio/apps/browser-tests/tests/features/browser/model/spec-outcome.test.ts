import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';

import type { TestResult } from '#src/features/browser/model/playwright-report.ts';
import { specOutcome } from '#src/features/browser/model/spec-outcome.ts';

/**
 * A passed test run with its recording.
 */
const PASSED: TestResult = {
  attachments: [
    {
      name: 'video',
      path: '/artifacts/video.webm',
    },
  ],
  status: 'passed',
  title: 'a test',
};

/**
 * A failed test run with its screenshot, recording and a colored failure message.
 */
const FAILED: TestResult = {
  attachments: [
    {
      name: 'screenshot',
      path: '/artifacts/test-failed-1.png',
    },
    {
      name: 'video',
      path: '/artifacts/failed.webm',
    },
  ],
  error: {
    message: 'Error: \u001B[31mlocator\u001B[39m not found',
  },
  status: 'failed',
  title: 'a test',
};

describe('Spec outcome', () => {
  it('passes a spec whose every test run passed, with its recording', () => {
    const outcome = specOutcome({
      errors: [],
      results: [PASSED],
    });

    assertNone(outcome.failure);
    assertSome(outcome.video, '/artifacts/video.webm');
    assertNone(outcome.screenshot);
  });

  it('passes a spec whose runs passed or were skipped, as long as one passed', () => {
    const outcome = specOutcome({
      errors: [],
      results: [
        {
          attachments: [],
          status: 'skipped',
          title: 'a test',
        },
        PASSED,
      ],
    });

    assertNone(outcome.failure);
  });

  it('fails a spec with the message of its failed run, without terminal colors', () => {
    const outcome = specOutcome({
      errors: [],
      results: [PASSED, FAILED],
    });

    assertSome(outcome.failure, 'a test: Error: locator not found');
  });

  it('names the innermost step a failed run ended in, after the steps around it', () => {
    const outcome = specOutcome({
      errors: [],
      results: [
        {
          ...FAILED,
          steps: [
            {
              title: 'open the viewer',
            },
            {
              error: {
                message: 'Step timeout of 10000ms exceeded.',
              },
              steps: [
                {
                  title: 'inner and fine',
                },
                {
                  error: {
                    message: 'Step timeout of 10000ms exceeded.',
                  },
                  title: 'close the viewer',
                },
              ],
              title: 'finish',
            },
          ],
        },
      ],
    });

    assertSome(outcome.failure, 'a test, in the step "finish > close the viewer": Error: locator not found');
  });

  it('lists every failed run of a spec, each under the title of its test, and none that passed', () => {
    const outcome = specOutcome({
      errors: [],
      results: [
        {
          ...FAILED,
          title: 'first test',
        },
        {
          ...PASSED,
          title: 'second test',
        },
        {
          attachments: [],
          status: 'timedOut',
          title: 'third test',
        },
      ],
    });

    assertSome(outcome.failure, 'first test: Error: locator not found\n\nthird test: The spec failed without a message.');
  });

  it('fails a spec whose runs were all skipped, as one that ran no test', () => {
    const outcome = specOutcome({
      errors: [],
      results: [
        {
          attachments: [],
          status: 'skipped',
          title: 'a test',
        },
      ],
    });

    assertSome(outcome.failure, 'The spec ran no test. Every run was skipped.');
  });

  it('keeps the screenshot of a failed spec', () => {
    const outcome = specOutcome({
      errors: [],
      results: [FAILED],
    });

    assertSome(outcome.screenshot, '/artifacts/test-failed-1.png');
    assertSome(outcome.video, '/artifacts/failed.webm');
  });

  it('fails a spec that timed out, even without a message', () => {
    const outcome = specOutcome({
      errors: [],
      results: [
        {
          attachments: [],
          status: 'timedOut',
          title: 'a test',
        },
      ],
    });

    assertSome(outcome.failure, 'a test: The spec failed without a message.');
  });

  it('fails a spec that ran no test', () => {
    const outcome = specOutcome({
      errors: [],
      results: [],
    });

    assertSome(outcome.failure, 'The spec ran no test.');
  });

  it('ignores an attachment that is not a file on disk', () => {
    const outcome = specOutcome({
      errors: [],
      results: [
        {
          attachments: [
            {
              name: 'video',
            },
          ],
          status: 'passed',
          title: 'a test',
        },
      ],
    });

    assertNone(outcome.video);
  });

  it('fails a spec that could not load with the reason Playwright gave, without terminal colors', () => {
    const outcome = specOutcome({
      errors: ['SyntaxError: \u001B[31mUnexpected token\u001B[39m'],
      results: [],
    });

    assertSome(outcome.failure, 'The spec could not load: SyntaxError: Unexpected token');
  });
});
