import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { ProcessSignalled } from '@microeinhundert/effect-kit';
import { GitFailed, GitRefused } from '@microeinhundert/git';
import { Option } from 'effect';
import { CliError } from 'effect/cli';

import { gitToolFailed, isCheckoutOf, mergedCommit } from '#src/features/pull-request/api/pull-request-checkout.ts';

/**
 * The head commit of the pull request under test.
 */
const HEAD_COMMIT = 'a1b2c3d';

describe('Pull request checkout', () => {
  it('accepts a checkout of the pull request head', () => {
    assert.isTrue(
      isCheckoutOf(
        {
          head: HEAD_COMMIT,
          mergedHead: Option.none(),
        },
        HEAD_COMMIT,
      ),
    );
  });

  it("accepts GitHub's merge commit of the pull request, whose second parent is its head", () => {
    assert.isTrue(
      isCheckoutOf(
        {
          head: 'f00d123',
          mergedHead: Option.some(HEAD_COMMIT),
        },
        HEAD_COMMIT,
      ),
    );
  });

  it('refuses a checkout of another commit', () => {
    assert.isFalse(
      isCheckoutOf(
        {
          head: 'f00d123',
          mergedHead: Option.some('0ther99'),
        },
        HEAD_COMMIT,
      ),
    );
  });

  it('reads the merged commit from the raw object of a merge commit', () => {
    assertSome(mergedCommit(`tree 4b825dc\nparent base111\nparent ${HEAD_COMMIT}\nauthor GitHub\n\nMerge`), HEAD_COMMIT);
  });

  it('reads no merged commit from a commit with one parent', () => {
    assertNone(mergedCommit('tree 4b825dc\nparent base111\nauthor Someone\n\nA change'));
  });

  it('prints what git refused with once, in the message that already ends in it', () => {
    const failure = gitToolFailed(
      GitFailed.make({
        args: ['rev-parse', '--verify', 'HEAD'],
        folder: '.',
        message: 'git rev-parse --verify HEAD in .: exit 128: fatal: not a git repository',
        reason: GitRefused.make({
          exitCode: 128,
          message: 'git exited with 128',
          stderr: 'fatal: not a git repository\n',
        }),
      }),
    );

    assert.strictEqual(failure[CliError.userMessage], 'git rev-parse --verify HEAD in .: exit 128: fatal: not a git repository');
  });

  it('keeps what git printed before a signal stopped it', () => {
    const failure = gitToolFailed(
      GitFailed.make({
        args: ['cat-file', '-p', HEAD_COMMIT],
        folder: '.',
        message: 'git cat-file -p a1b2c3d in . was stopped by SIGKILL before it finished',
        reason: ProcessSignalled.make({
          message: 'killed',
          signal: 'SIGKILL',
          stderr: 'warning',
          stdout: 'tree ',
        }),
      }),
    );

    assert.strictEqual(failure.output, 'tree warning');
  });
});
