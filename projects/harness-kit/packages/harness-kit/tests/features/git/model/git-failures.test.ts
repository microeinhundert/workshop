import { assert, describe, it } from '@effect/vitest';
import { String } from 'effect';

import { gitReadFailed, printedReadFailure } from '#src/features/git/model/git-failures.ts';

/**
 * A count git gave no answer to in a folder whose path is longer than a printed line.
 */
const failedIn = (problem: string) => {
  return gitReadFailed({
    args: ['rev-list', '--count', 'main..topic'],
    folder: `/work/${String.repeat('x', 1000)}`,
    problem,
  });
};

describe('a git read that gave no answer, as a line', () => {
  it('keeps the problem whole however long what git was asked is, so two problems never print as one', () => {
    const start = `git rev-list --count main..topic in /work/${String.repeat('x', 458)} […] gave no answer: `;

    assert.strictEqual(printedReadFailure(failedIn('fatal: bad object')), `${start}fatal: bad object`);
    assert.strictEqual(printedReadFailure(failedIn('fatal: out of memory')), `${start}fatal: out of memory`);
  });

  it('cuts the problem to a length of its own', () => {
    const failure = gitReadFailed({
      args: ['status'],
      folder: '/work',
      problem: String.repeat('y', 1000),
    });

    assert.strictEqual(printedReadFailure(failure), `git status in /work gave no answer: ${String.repeat('y', 500)} […]`);
  });
});
