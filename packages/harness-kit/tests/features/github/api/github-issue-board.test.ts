import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Function, Option, type Schema } from 'effect';

import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { AccountIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { argsOf, type GhCall, ghJson, type GhReply, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub Issues tracker of a stand-in repository.
 */
const TRACKER = gitHubIssues({
  host: Option.none(),
  mcpWriteTools: [],
  repository: 'acme/app',
  statuses: [],
  timeout: Duration.seconds(5),
});

/**
 * Runs an effect with the stand-in tracker on a scripted `gh` that answers each call as `answer` says.
 */
const withTracker = <Success, Failure>(answer: (call: GhCall) => Effect.Effect<GhReply, Schema.SchemaError>, use: (tracker: Tracker['Service']) => Effect.Effect<Success, Failure>) => {
  return runOnScriptedGh(answer, TRACKER, Tracker.use(use));
};

/**
 * The GraphQL answer for an issue with the given number of sub-issues.
 */
const subIssues = (totalCount: number) => {
  return ghJson({
    data: {
      repository: {
        issue: {
          number: 1,
          subIssues: {
            totalCount,
          },
        },
      },
    },
  });
};

describe('GitHub issue board', () => {
  it.effect('count is the total of GitHub search for the query, in one call', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker(
        Function.constant(
          ghJson({
            incomplete_results: false,
            items: [],
            total_count: 42,
          }),
        ),
        (tracker) => {
          return tracker.count({
            query: 'label:bug',
          });
        },
      );

      assert.deepStrictEqual(result, {
        count: 42,
      });

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'search/issues', '-X', 'GET', '-f', 'q=repo:acme/app is:issue label:bug', '-f', 'per_page=1']);
    });
  });

  it.effect('children names the issues that have sub-issues, in the order given', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker(
        (call) => {
          return subIssues(Array.contains(call.args, 'number=2') ? 0 : 3);
        },
        (tracker) => {
          return tracker.children({
            keys: ['1', '#2', '3'],
          });
        },
      );

      assert.deepStrictEqual(result, {
        parents: ['1', '3'],
      });

      assert.strictEqual(calls.length, 3);
    });
  });

  it.effect('find_recent searches the titles created within the minutes given, and keeps the exact title alone', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker(
        Function.constant(
          ghJson({
            items: [
              {
                html_url: 'https://github.com/acme/app/issues/20',
                number: 20,
                title: 'Parse heredocs again',
              },
              {
                html_url: 'https://github.com/acme/app/issues/21',
                number: 21,
                title: 'Parse heredocs',
              },
            ],
            total_count: 2,
          }),
        ),
        (tracker) => {
          return tracker.findRecent({
            project: 'acme/app',
            sinceMinutes: 60,
            title: 'Parse heredocs',
          });
        },
      );

      assert.deepStrictEqual(result, {
        issues: [
          {
            key: '21',
            title: 'Parse heredocs',
            url: 'https://github.com/acme/app/issues/21',
          },
        ],
      });

      assert.include(argsOf(calls, 0), 'q=repo:acme/app is:issue in:title "Parse heredocs" created:>=1969-12-31T23:00:00.000Z');
    });
  });

  it.effect('whoami names the account gh is signed in as', () => {
    return Effect.gen(function* () {
      const { result } = yield* withTracker(
        Function.constant(
          ghJson({
            login: 'octocat',
            name: null,
          }),
        ),
        (tracker) => {
          return tracker.whoami({});
        },
      );

      assert.deepStrictEqual(result, {
        accountId: AccountIdSchema.make('octocat'),
        name: 'octocat',
      });
    });
  });

  it.effect('rank, active_sprint and fields are unsupported, since GitHub Issues has no board', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker(Function.constant(ghJson(null)), (tracker) => {
        return Effect.all(
          [
            Effect.flip(
              tracker.rank({
                after: '1',
                keys: ['2'],
              }),
            ),
            Effect.flip(
              tracker.activeSprint({
                project: 'acme/app',
              }),
            ),
            Effect.flip(
              tracker.fields({
                project: 'acme/app',
              }),
            ),
          ],
          {
            concurrency: 1,
          },
        );
      });

      assert.deepStrictEqual(
        Array.map(result, (error) => {
          return error._tag;
        }),
        ['ExternalUnsupported', 'ExternalUnsupported', 'ExternalUnsupported'],
      );

      assert.deepStrictEqual(calls, []);
    });
  });
});
