import { assert, describe, it } from '@effect/vitest';

import { descriptionMarkdown, issueStatus } from '#src/features/jira/model/jira-issue-details.ts';

describe('Jira issue details', () => {
  it('a description an older API sends as text passes as it is, and none is the empty text', () => {
    assert.deepStrictEqual([descriptionMarkdown('*already text*'), descriptionMarkdown(null), descriptionMarkdown(undefined)], ['*already text*', '', '']);
  });

  it('a status category Jira has not named stands as to do', () => {
    assert.deepStrictEqual(
      issueStatus({
        name: 'Parked',
        statusCategory: {
          key: 'undefined',
        },
      }),
      {
        category: 'to_do',
        name: 'Parked',
      },
    );
  });
});
