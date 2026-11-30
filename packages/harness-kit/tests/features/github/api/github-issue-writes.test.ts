import { assert, describe, it } from '@effect/vitest';
import { decodeJson } from '@studio/test-kit/shared/lib/wire.ts';
import { Array, Duration, Effect, Function, Option, pipe, String } from 'effect';

import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { LinkIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { argsOf, type GhCall, ghJson, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub Issues tracker of a stand-in repository, with one labelled status.
 */
const TRACKER = gitHubIssues({
  mcpWriteTools: [],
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
 * An issue as GitHub's REST API answers for it.
 */
const REST_ISSUE = {
  html_url: 'https://github.com/acme/app/issues/12',
  id: 9012,
  labels: [
    {
      name: 'bug',
    },
  ],
  number: 12,
  state: 'open',
};

/**
 * A `gh` that answers every call with the stand-in issue, as GitHub answers a read, a create or an update of it.
 */
const answerWithIssue = (_call: GhCall) => {
  return ghJson(REST_ISSUE);
};

/**
 * Runs an effect with the stand-in tracker on a `gh` that answers every call with the stand-in issue.
 */
const withTracker = <Success, Failure>(use: (tracker: Tracker['Service']) => Effect.Effect<Success, Failure>) => {
  return runOnScriptedGh(answerWithIssue, TRACKER, Tracker.use(use));
};

/**
 * The JSON body the call of the given index sent on standard input.
 */
const bodyOf = (calls: readonly GhCall[], index: number) => {
  return Array.get(calls, index).pipe(
    Option.map((call) => {
      return call.stdin;
    }),
    Option.getOrElse(Function.constant('null')),
    decodeJson,
  );
};

describe('GitHub issue writes', () => {
  it.effect('creates an issue with its fields and type, then makes it a sub-issue of its parent', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker((tracker) => {
        return tracker.createIssue({
          descriptionMd: 'Steps.',
          fields: {
            labels: ['bug'],
          },
          parent: Option.some('#10'),
          project: '',
          title: 'Flaky test',
          type: 'Bug',
        });
      });

      assert.deepStrictEqual(argsOf(calls, 0), ['api', '-X', 'POST', 'repos/acme/app/issues', '--input', '-']);
      const firstBody = yield* bodyOf(calls, 0);
      assert.deepStrictEqual(firstBody, {
        body: 'Steps.',
        labels: ['bug'],
        title: 'Flaky test',
        type: 'Bug',
      });
      assert.deepStrictEqual(argsOf(calls, 1), ['api', '-X', 'POST', 'repos/acme/app/issues/10/sub_issues', '--input', '-']);
      const secondBody = yield* bodyOf(calls, 1);
      assert.deepStrictEqual(secondBody, {
        sub_issue_id: 9012,
      });
      assert.deepStrictEqual(result, {
        key: '12',
        url: 'https://github.com/acme/app/issues/12',
      });
    });
  });

  it.effect('creates an issue in the repository its project names, without a type or parent', () => {
    return Effect.gen(function* () {
      const { calls } = yield* withTracker((tracker) => {
        return tracker.createIssue({
          descriptionMd: '',
          fields: {},
          parent: Option.none(),
          project: 'acme/other',
          title: 'Chore',
          type: '',
        });
      });

      assert.strictEqual(calls.length, 1);
      assert.include([...argsOf(calls, 0)], 'repos/acme/other/issues');
      const firstBody = yield* bodyOf(calls, 0);
      assert.notProperty(firstBody, 'type');
    });
  });

  it.effect('updates the fields of an issue by their GitHub names', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker((tracker) => {
        return tracker.update({
          fields: {
            title: 'Renamed',
          },
          key: '12',
        });
      });

      assert.deepStrictEqual(argsOf(calls, 0), ['api', '-X', 'PATCH', 'repos/acme/app/issues/12', '--input', '-']);
      const firstBody = yield* bodyOf(calls, 0);
      assert.deepStrictEqual(firstBody, {
        title: 'Renamed',
      });
      assert.deepStrictEqual(result, {});
    });
  });

  it.effect('moves an issue to a configured status: its state, and its labels with the status label', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker((tracker) => {
        return tracker.transition({
          key: '12',
          to: 'In Review',
        });
      });

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'repos/acme/app/issues/12']);
      const secondBody = yield* bodyOf(calls, 1);
      assert.deepStrictEqual(secondBody, {
        labels: ['bug', 'in review'],
        state: 'open',
      });
      assert.deepStrictEqual(result.status, {
        category: 'in_progress',
        name: 'In Review',
      });
    });
  });

  it.effect('closes an issue and drops the labels of every configured status', () => {
    return Effect.gen(function* () {
      const { calls } = yield* runOnScriptedGh(
        Function.constant(
          ghJson({
            ...REST_ISSUE,
            labels: [
              {
                name: 'in review',
              },
            ],
          }),
        ),
        TRACKER,
        Tracker.use((tracker) => {
          return tracker.transition({
            key: '12',
            to: 'Closed',
          });
        }),
      );

      const secondBody = yield* bodyOf(calls, 1);
      assert.deepStrictEqual(secondBody, {
        labels: [],
        state: 'closed',
      });
    });
  });

  it.effect('refuses a status the tracker does not have', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker((tracker) => {
        return Effect.flip(
          tracker.transition({
            key: '12',
            to: 'Deploying',
          }),
        );
      });

      assert.strictEqual(result.message, 'gh transition: refused (invalid): Deploying is not a status of acme/app');
      assert.isEmpty(calls);
    });
  });

  it.effect('links an issue as a sub-issue of another', () => {
    return Effect.gen(function* () {
      const { calls } = yield* withTracker((tracker) => {
        return tracker.link({
          from: '12',
          to: '10',
          type: 'parent',
        });
      });

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'repos/acme/app/issues/12']);
      assert.deepStrictEqual(argsOf(calls, 1), ['api', '-X', 'POST', 'repos/acme/app/issues/10/sub_issues', '--input', '-']);
      const secondBody = yield* bodyOf(calls, 1);
      assert.deepStrictEqual(secondBody, {
        sub_issue_id: 9012,
      });
    });
  });

  it.effect('removes a sub-issue link by the id get_issue gave it', () => {
    return Effect.gen(function* () {
      const { calls } = yield* withTracker((tracker) => {
        return tracker.link({
          remove: LinkIdSchema.make('parent:12:10'),
        });
      });

      assert.deepStrictEqual(argsOf(calls, 1), ['api', '-X', 'DELETE', 'repos/acme/app/issues/10/sub_issue', '--input', '-']);
      const secondBody = yield* bodyOf(calls, 1);
      assert.deepStrictEqual(secondBody, {
        sub_issue_id: 9012,
      });
    });
  });

  it.effect.each([
    {
      link: {
        from: '12',
        to: '10',
        type: 'blocks',
      },
      problem: 'GitHub Issues links only as parent, not blocks',
    },
    {
      link: {
        remove: LinkIdSchema.make('blocks:12:10'),
      },
      problem: 'blocks:12:10 is not the id of a GitHub sub-issue link',
    },
  ])('refuses a link GitHub Issues does not have: $problem', ({ link, problem }) => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker((tracker) => {
        return Effect.flip(tracker.link(link));
      });

      assert.isTrue(pipe(result.message, String.endsWith(problem)));
      assert.isEmpty(calls);
    });
  });
});
