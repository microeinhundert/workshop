import { assert, describe, it } from '@effect/vitest';

import { screenshotProblem } from '#src/features/capture/model/page-checks.ts';

describe('Page checks', () => {
  it('reports a failed screenshot by the first line of its message, without terminal colours', () => {
    const error = new Error('\u001B[31mExpected an image 768px by 1024px, received 768px by 1100px.\u001B[39m\n\n  Snapshot: result-details.768.png');

    assert.strictEqual(screenshotProblem(error), 'screenshot: Expected an image 768px by 1024px, received 768px by 1100px.');
  });

  it('reports a thrown value that is not an error by its text', () => {
    assert.strictEqual(screenshotProblem('the page closed\nwhile comparing'), 'screenshot: the page closed');
  });
});
