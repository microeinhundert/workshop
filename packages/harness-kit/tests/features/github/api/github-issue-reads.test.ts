import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Function, Option, type Schema } from 'effect';

import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { LinkIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { argsOf, ghFailure, ghJson, type GhReply, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub Issues tracker of a stand-in repository, with one labelled status.
 */
const TRACKER = gitHubIssues({
  mcpWriteTools: ['mcp__github__create_issue'],
  repository: 'acme/app',
  statuses: [
    {
      category: 'in_progress',
      labels: ['in review'],
      name: 'In Review',
      state: 'open',
    },
  ],
  timeout: Duration.seconds(5),
});

/**
 * Runs an effect with the stand-in tracker on a scripted `gh` that answers every call with the given reply.
 */
const withTracker = <Success, Failure>(reply: Effect.Effect<GhReply, Schema.SchemaError>, use: (tracker: Tracker['Service']) => Effect.Effect<Success, Failure>) => {
  return runOnScriptedGh(Function.constant(reply), TRACKER, Tracker.use(use));
};

/**
 * An issue as GitHub's GraphQL API answers it, with the given changes.
 */
const gqlIssue = (changes: { readonly [Key in string]: Schema.Json }) => {
  return ghJson({
    data: {
      repository: {
        issue: {
          assignees: {
            nodes: [],
          },
          body: 'Steps to reproduce.',
          issueType: null,
          labels: {
            nodes: [],
          },
          number: 12,
          parent: null,
          state: 'OPEN',
          subIssues: {
            nodes: [],
          },
          title: 'Flaky test',
          ...changes,
        },
      },
    },
  });
};

/**
 * Reads issue #12 from a `gh` that answers with the given reply.
 */
const getIssue12 = (reply: Effect.Effect<GhReply, Schema.SchemaError>) => {
  return withTracker(reply, (tracker) => {
    return tracker.getIssue({
      fields: [],
      key: '#12',
    });
  });
};

describe('GitHub issue reads', () => {
  it.effect('reads an issue with its status from its labels, its assignee, type, parent and sub-issues', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* getIssue12(
        gqlIssue({
          assignees: {
            nodes: [
              {
                login: 'dev',
                name: 'Dev Eloper',
              },
            ],
          },
          issueType: {
            name: 'Bug',
          },
          labels: {
            nodes: [
              {
                name: 'in review',
              },
            ],
          },
          parent: {
            number: 10,
          },
          subIssues: {
            nodes: [
              {
                number: 13,
              },
            ],
          },
        }),
      );

      assert.includeMembers([...argsOf(calls, 0)], ['graphql', 'owner=acme', 'name=app', 'number=12']);
      assert.deepStrictEqual(result.status, {
        category: 'in_progress',
        name: 'In Review',
      });
      assert.deepStrictEqual(
        result.assignee,
        Option.some({
          accountId: 'dev',
          name: 'Dev Eloper',
        }),
      );
      assert.deepStrictEqual(
        result.type,
        Option.some({
          level: 0,
          name: 'Bug',
        }),
      );
      assert.deepStrictEqual(result.parent, Option.some('10'));
      assert.deepStrictEqual(result.links, [
        {
          from: '12',
          id: LinkIdSchema.make('parent:12:10'),
          to: '10',
          type: 'parent',
        },
        {
          from: '13',
          id: LinkIdSchema.make('parent:13:12'),
          to: '12',
          type: 'parent',
        },
      ]);
    });
  });

  it.effect('reads a closed issue without labels as Closed', () => {
    return Effect.gen(function* () {
      const { result } = yield* getIssue12(
        gqlIssue({
          state: 'CLOSED',
        }),
      );

      assert.deepStrictEqual(result.status, {
        category: 'done',
        name: 'Closed',
      });
      assert.deepStrictEqual(result.assignee, Option.none());
      assert.deepStrictEqual(result.type, Option.none());
    });
  });

  it.effect('says an issue GitHub cannot resolve is not found', () => {
    return Effect.gen(function* () {
      const failure = yield* ghFailure(1, 'GraphQL: Could not resolve to an Issue with the number of 12. (repository.issue)').pipe(getIssue12, Effect.flip);

      assert.strictEqual(failure._tag, 'ExternalNotFound');
    });
  });

  it.effect('refuses a key that is not an issue number without calling gh', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker(gqlIssue({}), (tracker) => {
        return Effect.flip(
          tracker.getIssue({
            fields: [],
            key: 'T-1',
          }),
        );
      });

      assert.strictEqual(result._tag, 'ExternalRefused');
      assert.strictEqual(result.message, 'gh get_issue: refused (invalid): T-1 is not a GitHub issue number');
      assert.isEmpty(calls);
    });
  });

  it.effect('searches the repository issues page by page', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker(
        ghJson({
          items: [
            {
              number: 3,
            },
            {
              number: 4,
            },
          ],
          total_count: 5,
        }),
        (tracker) => {
          return tracker.search({
            cursor: Option.some('2'),
            fields: [],
            limit: 2,
            query: 'label:bug',
          });
        },
      );

      assert.includeMembers([...argsOf(calls, 0)], ['search/issues', 'q=repo:acme/app is:issue label:bug', 'per_page=2', 'page=2']);
      assert.deepStrictEqual(result.issues, [
        {
          key: '3',
        },
        {
          key: '4',
        },
      ]);
      assert.deepStrictEqual(result.nextCursor, Option.some('3'));
    });
  });

  it.effect('ends the search on the last page', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker(
        ghJson({
          items: [
            {
              number: 3,
            },
          ],
          total_count: 1,
        }),
        (tracker) => {
          return tracker.search({
            cursor: Option.none(),
            fields: [],
            limit: 2,
            query: 'flaky',
          });
        },
      );

      assert.include([...argsOf(calls, 0)], 'page=1');
      assert.deepStrictEqual(result.nextCursor, Option.none());
    });
  });

  it.effect('says what counts as a write to GitHub Issues', () => {
    return Effect.gen(function* () {
      const { result } = yield* withTracker(ghJson(null), (tracker) => {
        return tracker.capabilities({});
      });

      assert.strictEqual(result.issueUrlTemplate, 'https://github.com/acme/app/issues/{key}');
      assert.isTrue(new RegExp(`^${result.keyPattern}$`, 'u').test('12'));
      assert.deepStrictEqual(result.mcpWriteTools, ['mcp__github__create_issue']);
      assert.isTrue(new RegExp(result.createPatterns[0] ?? '', 'u').test('gh issue create --title x'));
      assert.includeMembers([...result.operations], ['get_issue', 'search', 'create_issue', 'update', 'transition', 'link']);
    });
  });
});
