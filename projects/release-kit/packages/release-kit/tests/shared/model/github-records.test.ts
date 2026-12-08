import { assert, describe, it } from '@effect/vitest';
import { String } from 'effect';

import { signOffDescription } from '#src/features/steps/lib/lane-step.ts';
import { DESCRIPTION_LIMIT, statusDescription } from '#src/shared/model/github-records.ts';

/**
 * A scoped package name long enough to push a status description past GitHub's limit.
 */
const LONG_SCOPED_NAME = '@acme-corporation-of-very-long-names/widgets-with-a-name-that-keeps-going-and-going';

/**
 * A failure message as long as npm's often are.
 */
const LONG_FAILURE = `npm dist-tag add failed: ${String.repeat('npm ERR! 403 Forbidden - PUT https://registry.npmjs.org/-/package/widgets/dist-tags/latest; ', 3)}`;

/**
 * A row of the table: a description and what it is bounded to.
 */
interface DescriptionRow {
  readonly description: string;
  readonly title: string;
}

describe('Deployment status descriptions', () => {
  it('keeps a description within the limit as it is', () => {
    assert.strictEqual(statusDescription('Deployed to prod under the dist-tag latest.'), 'Deployed to prod under the dist-tag latest.');
  });

  it.each<DescriptionRow>([
    {
      description: `Moving the dist-tag latest failed: ${LONG_FAILURE}`,
      title: 'a description built from a long failure message',
    },
    {
      description: signOffDescription({
        distTag: 'latest',
        lane: 'prod',
        prerelease: false,
        tag: `${LONG_SCOPED_NAME}@1.3.0`,
        version: '1.3.0',
        workspace: LONG_SCOPED_NAME,
      }),
      title: 'a sign-off description built from a long scoped name',
    },
  ])('bounds $title to GitHub’s 140 characters, ending it with an ellipsis', ({ description }) => {
    const bounded = statusDescription(description);

    assert.isAbove(description.length, DESCRIPTION_LIMIT);
    assert.strictEqual(DESCRIPTION_LIMIT, 140);
    assert.strictEqual(bounded.length, DESCRIPTION_LIMIT);
    assert.isTrue(String.endsWith(bounded, '…'));
    assert.isTrue(String.startsWith(description, String.slice(bounded, 0, DESCRIPTION_LIMIT - 1)));
  });
});
