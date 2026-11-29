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

  it('passes a spec whose runs passed or were skipped', () => {
    const outcome = specOutcome({
      errors: [],
      results: [
        {
          attachments: [],
          status: 'skipped',
        },
        PASSED,
      ],
    });

    assertNone(outcome.failure);
  });

  it('fails a spec with the message of its first failed run, without terminal colors', () => {
    const outcome = specOutcome({
      errors: [],
      results: [PASSED, FAILED],
    });

    assertSome(outcome.failure, 'Error: locator not found');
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
        },
      ],
    });

    assertSome(outcome.failure, 'The spec failed without a message.');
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
