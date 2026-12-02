import { assert, describe, it } from '@effect/vitest';
import type { WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Effect } from 'effect';

import { jiraWithRecordings, type Recording, sentAt } from '#tests/helpers/jira-http.ts';
import { ISSUE_T1, ISSUE_T12 } from '#tests/helpers/jira-recordings.ts';

/**
 * A recorded answer to `GET /rest/api/3/issue/{key}`.
 */
const issueAnswer = (key: string, body: WireValue): Recording => {
  return {
    body,
    method: 'GET',
    path: `/rest/api/3/issue/${key}`,
    status: 200,
  };
};

describe('Jira reads of named fields', () => {
  it.effect('get_issue reads the estimate and the sprints from the board’s fields and the sub-tasks as keys, by the names the caller used', () => {
    return Effect.gen(function* () {
      const answer = {
        ...ISSUE_T12,
        fields: {
          ...ISSUE_T12.fields,
          customfield_10020: [
            {
              boardId: 3,
              id: 41,
              name: 'Sprint 41',
              state: 'closed',
            },
            {
              boardId: 3,
              id: 42,
              name: 'Sprint 42',
              state: 'active',
            },
          ],
          labels: ['parser'],
          subtasks: [
            {
              fields: {
                summary: 'Heredoc tabs',
              },
              key: 'T-14',
            },
          ],
        },
      };

      const { sent, tracker } = yield* jiraWithRecordings([issueAnswer('T-12', answer), issueAnswer('T-1', ISSUE_T1)]);

      const issue = yield* tracker.getIssue({
        fields: ['estimate', 'sprint', 'subtasks', 'labels'],
        key: 'T-12',
      });

      const bare = yield* tracker.getIssue({
        fields: ['estimate', 'sprint', 'subtasks'],
        key: 'T-1',
      });

      const request = yield* sentAt(sent, 0);

      assert.strictEqual(request.url.searchParams.get('fields'), 'summary,status,issuetype,assignee,description,parent,issuelinks,customfield_10016,customfield_10020,subtasks,labels');

      assert.deepStrictEqual(issue.fields, {
        estimate: 3,
        labels: ['parser'],
        sprint: [
          {
            id: 41,
            name: 'Sprint 41',
            state: 'closed',
          },
          {
            id: 42,
            name: 'Sprint 42',
            state: 'active',
          },
        ],
        subtasks: ['T-14'],
      });

      assert.deepStrictEqual(bare.fields, {
        estimate: null,
        sprint: [],
        subtasks: [],
      });
    });
  });
});
