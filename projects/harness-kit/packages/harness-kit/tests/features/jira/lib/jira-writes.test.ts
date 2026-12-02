import { assert, describe, it } from '@effect/vitest';
import type { WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Effect, Option } from 'effect';

import { jiraWithRecordings, type Recording, sentAt } from '#tests/helpers/jira-http.ts';
import { CREATED_T14, TRANSITIONS_T12 } from '#tests/helpers/jira-recordings.ts';

/**
 * A recorded answer to `POST /rest/api/3/issue` with the given status.
 */
const createAnswer = (status: number, body: WireValue): Recording => {
  return {
    body,
    method: 'POST',
    path: '/rest/api/3/issue',
    status,
  };
};

/**
 * The transitions T-12 can take, and the answer to taking one.
 */
const TRANSITION_ANSWERS: readonly Recording[] = [
  {
    body: TRANSITIONS_T12,
    method: 'GET',
    path: '/rest/api/3/issue/T-12/transitions',
    status: 200,
  },
  {
    method: 'POST',
    path: '/rest/api/3/issue/T-12/transitions',
    status: 204,
  },
];

/**
 * A create of a story with a parent and two fields of Jira's own.
 */
const STORY = {
  descriptionMd: 'Do it.',
  fields: {
    customfield_10016: 2,
    labels: ['parser'],
  },
  parent: Option.some('T-10'),
  project: 'T',
  title: 'Parse here-strings',
  type: 'Story',
};

describe('Jira writes', () => {
  it.effect('create_issue answers the key Jira gave the issue, with its link', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([createAnswer(201, CREATED_T14)]);

      const created = yield* tracker.createIssue(STORY);

      assert.deepStrictEqual(created, {
        key: 'T-14',
        url: 'https://example.atlassian.net/browse/T-14',
      });
    });
  });

  it.effect('the create carries the project, the type, the summary, the description as rich text, the parent and the fields as given', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([createAnswer(201, CREATED_T14)]);

      yield* tracker.createIssue(STORY);

      const request = yield* sentAt(sent, 0);

      assert.deepStrictEqual(request.body, {
        fields: {
          customfield_10016: 2,
          description: {
            content: [
              {
                content: [
                  {
                    text: 'Do it.',
                    type: 'text',
                  },
                ],
                type: 'paragraph',
              },
            ],
            type: 'doc',
            version: 1,
          },
          issuetype: {
            name: 'Story',
          },
          labels: ['parser'],
          parent: {
            key: 'T-10',
          },
          project: {
            key: 'T',
          },
          summary: 'Parse here-strings',
        },
      });
    });
  });

  it.effect('a refused create is refused with the reason Jira gave', () => {
    return Effect.gen(function* () {
      const refusal = {
        errorMessages: [],
        errors: {
          summary: 'You must specify a summary of the issue.',
        },
      };

      const { tracker } = yield* jiraWithRecordings([createAnswer(400, refusal)]);

      const error = yield* Effect.flip(
        tracker.createIssue({
          ...STORY,
          parent: Option.none(),
          title: '',
        }),
      );

      assert.strictEqual(error.message, 'jira create_issue: refused (invalid): Jira answered 400: summary: You must specify a summary of the issue.');
    });
  });

  it.effect('update sets the fields, a Markdown description as rich text', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([
        {
          method: 'PUT',
          path: '/rest/api/3/issue/T-12',
          status: 204,
        },
      ]);

      const answer = yield* tracker.update({
        fields: {
          description: '# Goal',
          labels: ['a'],
        },
        key: 'T-12',
      });

      const request = yield* sentAt(sent, 0);

      assert.deepStrictEqual(answer, {});

      assert.deepStrictEqual(request.body, {
        fields: {
          description: {
            content: [
              {
                attrs: {
                  level: 1,
                },
                content: [
                  {
                    text: 'Goal',
                    type: 'text',
                  },
                ],
                type: 'heading',
              },
            ],
            type: 'doc',
            version: 1,
          },
          labels: ['a'],
        },
      });
    });
  });

  it.effect('transition takes the transition to a status the word names, and answers the new status', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings(TRANSITION_ANSWERS);

      const answer = yield* tracker.transition({
        key: 'T-12',
        to: 'review',
      });

      const request = yield* sentAt(sent, 1);

      assert.deepStrictEqual(answer, {
        status: {
          category: 'in_progress',
          name: 'In Review',
        },
      });

      assert.deepStrictEqual(request.body, {
        transition: {
          id: '21',
        },
      });
    });
  });

  it.effect('a status no transition leads to is refused with the statuses the issue can move to', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings(TRANSITION_ANSWERS);

      const error = yield* Effect.flip(
        tracker.transition({
          key: 'T-12',
          to: 'Blocked',
        }),
      );

      assert.strictEqual(error.message, 'jira transition: refused (invalid): no transition leads to Blocked; the issue can move to: In Review, Done');
    });
  });
});
