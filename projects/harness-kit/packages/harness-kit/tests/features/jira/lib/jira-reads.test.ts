import { assert, describe, it } from '@effect/vitest';
import type { WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Effect, Option } from 'effect';

import { AccountIdSchema, LinkIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { jiraWithRecordings, type Recording, sentAt } from '#tests/helpers/jira-http.ts';
import { ISSUE_DOES_NOT_EXIST, ISSUE_T1, ISSUE_T12, keysPage } from '#tests/helpers/jira-recordings.ts';

/**
 * A recorded answer to one search page.
 */
const searchAnswer = (body: WireValue, status = 200): Recording => {
  return {
    body,
    method: 'POST',
    path: '/rest/api/3/search/jql',
    status,
  };
};

/**
 * A recorded answer to `GET /rest/api/3/issue/{key}`.
 */
const issueAnswer = (key: string, body: WireValue, status = 200): Recording => {
  return {
    body,
    method: 'GET',
    path: `/rest/api/3/issue/${key}`,
    status,
  };
};

describe('Jira reads', () => {
  it.effect('get_issue reads the issue with its description converted to Markdown and its links with their direction', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([issueAnswer('T-12', ISSUE_T12)]);

      const issue = yield* tracker.getIssue({
        fields: [],
        key: 'T-12',
      });

      assert.deepStrictEqual(issue, {
        assignee: Option.some({
          accountId: AccountIdSchema.make('5b10a2844c20165700ede21g'),
          name: 'Ada Example',
        }),
        descriptionMd: '## Goal\n\nParse the `lib.sh` cases.',
        fields: {},
        key: 'T-12',
        links: [
          {
            from: 'T-12',
            id: LinkIdSchema.make('10001'),
            to: 'T-13',
            type: 'blocks',
          },
          {
            from: 'T-11',
            id: LinkIdSchema.make('10002'),
            to: 'T-12',
            type: 'Relates',
          },
        ],
        parent: Option.some('T-10'),
        status: {
          category: 'in_progress',
          name: 'In Progress',
        },
        title: 'Parse heredocs',
        type: Option.some({
          level: 0,
          name: 'Story',
        }),
      });
    });
  });

  it.effect('get_issue asks for the fields it reads and the ones the caller names', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([issueAnswer('T-12', ISSUE_T12)]);

      yield* tracker.getIssue({
        fields: ['customfield_10016', 'summary'],
        key: 'T-12',
      });

      const request = yield* sentAt(sent, 0);

      assert.strictEqual(request.url.searchParams.get('fields'), 'summary,status,issuetype,assignee,description,parent,issuelinks,customfield_10016');
    });
  });

  it.effect('an issue without an assignee, description, parent or links reads them as none', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([issueAnswer('T-1', ISSUE_T1)]);

      const issue = yield* tracker.getIssue({
        fields: [],
        key: 'T-1',
      });

      assert.deepStrictEqual(
        [issue.assignee, issue.descriptionMd, issue.parent, issue.links, issue.status.category, issue.type],
        [
          Option.none(),
          '',
          Option.none(),
          [],
          'to_do',
          Option.some({
            level: 1,
            name: 'Epic',
          }),
        ],
      );
    });
  });

  it.effect('a missing issue is refused as not found, with the reason Jira gave', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([issueAnswer('T-99', ISSUE_DOES_NOT_EXIST, 404)]);

      const error = yield* Effect.flip(
        tracker.getIssue({
          fields: [],
          key: 'T-99',
        }),
      );

      assert.deepStrictEqual([error._tag, error.message], ['ExternalNotFound', 'jira get_issue: not found: Jira answered 404: Issue does not exist or you do not have permission to see it.']);
    });
  });

  it.effect('a malformed key is refused as invalid before any request', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([]);

      const error = yield* Effect.flip(
        tracker.getIssue({
          fields: [],
          key: 't-12; DROP',
        }),
      );

      const requests = yield* sent;

      assert.strictEqual(error.message, 'jira get_issue: refused (invalid): t-12; DROP is not an issue key ([A-Z][A-Z0-9]*-[0-9]+)');
      assert.deepStrictEqual(requests, []);
    });
  });

  it.effect('search passes the query, the fields, the limit and the cursor, and answers the next cursor', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([searchAnswer(keysPage(['T-1', 'T-2'], 'page-2'))]);

      const page = yield* tracker.search({
        cursor: Option.some('page-1'),
        fields: ['summary'],
        limit: 2,
        query: 'project = T',
      });

      const request = yield* sentAt(sent, 0);

      assert.deepStrictEqual(page, {
        issues: [
          {
            key: 'T-1',
          },
          {
            key: 'T-2',
          },
        ],
        nextCursor: Option.some('page-2'),
      });

      assert.deepStrictEqual(request.body, {
        fields: ['summary'],
        jql: 'project = T',
        maxResults: 2,
        nextPageToken: 'page-1',
      });
    });
  });

  it.effect('find_recent asks for the summary on the project within the time given, escaping a quote and a backslash', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([searchAnswer(keysPage([], null))]);

      yield* tracker.findRecent({
        project: 'T',
        sinceMinutes: 60,
        title: String.raw`Fix "quoted" \ path`,
      });

      const request = yield* sentAt(sent, 0);

      assert.deepStrictEqual(request.body, {
        fields: ['summary'],
        jql: String.raw`project = "T" AND summary ~ "Fix \"quoted\" \\ path" AND created >= -60m ORDER BY created ASC`,
        maxResults: 100,
      });
    });
  });

  it.effect('find_recent returns the issue with exactly the title, with its link, and not one that only contains it', () => {
    return Effect.gen(function* () {
      const page = {
        isLast: true,
        issues: [
          {
            key: 'T-19',
          },
          {
            fields: {
              summary: 'Parse heredocs again',
            },
            key: 'T-20',
          },
          {
            fields: {
              summary: 'Parse heredocs',
            },
            key: 'T-21',
          },
        ],
      };

      const { tracker } = yield* jiraWithRecordings([searchAnswer(page)]);

      const found = yield* tracker.findRecent({
        project: 'T',
        sinceMinutes: 60,
        title: 'Parse heredocs',
      });

      assert.deepStrictEqual(found, {
        issues: [
          {
            key: 'T-21',
            title: 'Parse heredocs',
            url: 'https://example.atlassian.net/browse/T-21',
          },
        ],
      });
    });
  });
});
