import { assert, describe, it } from '@effect/vitest';
import type { WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Effect, Option } from 'effect';

import { AccountIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { jiraWithRecordings, type Recording, sentAt } from '#tests/helpers/jira-http.ts';
import { keysPage, MYSELF } from '#tests/helpers/jira-recordings.ts';

/**
 * A recorded answer to one search page.
 */
const searchAnswer = (body: WireValue): Recording => {
  return {
    body,
    method: 'POST',
    path: '/rest/api/3/search/jql',
    status: 200,
  };
};

/**
 * A search page whose issues name their parents: T-7 is a child of T-3, T-8 of T-1; T-6, read without its fields, names
 * none. Without `isLast` or a page token, it is the last page.
 */
const CHILDREN_PAGE = {
  issues: [
    {
      key: 'T-6',
    },
    {
      fields: {
        parent: {
          key: 'T-3',
        },
      },
      key: 'T-7',
    },
    {
      fields: {
        parent: {
          key: 'T-1',
        },
      },
      key: 'T-8',
    },
  ],
};

/**
 * A search page whose issue is in a closed sprint and the active one.
 */
const SPRINT_PAGE = {
  isLast: true,
  issues: [
    {
      fields: {
        customfield_10020: [
          {
            boardId: 1,
            id: 7,
            name: 'Sprint 7',
            state: 'closed',
          },
          {
            boardId: 1,
            id: 8,
            name: 'Sprint 8',
            state: 'active',
          },
        ],
      },
      key: 'T-12',
    },
  ],
};

describe('Jira board', () => {
  it.effect('children names the given issues that are parents, in their given order', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([searchAnswer(CHILDREN_PAGE)]);

      const answer = yield* tracker.children({
        keys: ['T-1', 'T-2', 'T-3'],
      });

      const request = yield* sentAt(sent, 0);

      assert.deepStrictEqual(answer, {
        parents: ['T-1', 'T-3'],
      });

      assert.deepStrictEqual(request.body, {
        fields: ['parent'],
        jql: 'parent in ("T-1", "T-2", "T-3")',
        maxResults: 100,
      });
    });
  });

  it.effect('children of no issues asks Jira nothing', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([]);

      const answer = yield* tracker.children({
        keys: [],
      });

      const requests = yield* sent;

      assert.deepStrictEqual([answer.parents, requests], [[], []]);
    });
  });

  it.effect('active_sprint reads the active sprint from the configured sprint field', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([searchAnswer(SPRINT_PAGE)]);

      const answer = yield* tracker.activeSprint({
        project: 'T',
      });

      const request = yield* sentAt(sent, 0);

      assert.deepStrictEqual(
        Option.map(answer.sprint, (sprint) => {
          return [sprint.id, sprint.name];
        }),
        Option.some([8, 'Sprint 8']),
      );

      assert.deepStrictEqual(request.body, {
        fields: ['customfield_10020'],
        jql: 'project = "T" AND sprint in openSprints()',
        maxResults: 100,
      });
    });
  });

  it.effect('active_sprint is none without an open sprint', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([searchAnswer(keysPage([], null))]);

      const answer = yield* tracker.activeSprint({
        project: 'T',
      });

      assert.deepStrictEqual(answer, {
        sprint: Option.none(),
      });
    });
  });

  it.effect('active_sprint is unsupported for a project without a sprint field', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([], {
        fields: {},
      });

      const error = yield* Effect.flip(
        tracker.activeSprint({
          project: 'T',
        }),
      );

      assert.deepStrictEqual([error._tag, error.message], ['ExternalUnsupported', 'jira active_sprint: unsupported: no sprint field is configured for T']);
    });
  });

  it.effect('fields gives the configured field ids, a project override first', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([], {
        projectFields: {
          OPS: {
            estimate: 'customfield_20000',
          },
        },
      });

      const ops = yield* tracker.fields({
        project: 'OPS',
      });

      const other = yield* tracker.fields({
        project: 'T',
      });

      assert.deepStrictEqual(
        [ops, other],
        [
          {
            estimate: 'customfield_20000',
            sprint: 'customfield_10020',
          },
          {
            estimate: 'customfield_10016',
            sprint: 'customfield_10020',
          },
        ],
      );
    });
  });

  it.effect('whoami names the account the credentials sign in as', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([
        {
          body: MYSELF,
          method: 'GET',
          path: '/rest/api/3/myself',
          status: 200,
        },
      ]);

      const account = yield* tracker.whoami({});

      assert.deepStrictEqual(account, {
        accountId: AccountIdSchema.make('5b10a2844c20165700ede21g'),
        name: 'Ada Example',
      });
    });
  });
});
