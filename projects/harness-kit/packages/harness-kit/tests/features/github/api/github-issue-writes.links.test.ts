import { assert, describe, it } from '@effect/vitest';
import { decodeJson } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Duration, Effect, Function, Option, pipe, String } from 'effect';

import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { LinkIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { argsOf, type GhCall, ghJson, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub Issues tracker of a stand-in repository, with one labelled status.
 */
const TRACKER = gitHubIssues({
  host: Option.none(),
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

describe('GitHub issue links', () => {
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

  it.effect('links an issue as blocking another through GitHub’s issue dependencies', () => {
    return Effect.gen(function* () {
      const { calls } = yield* withTracker((tracker) => {
        return tracker.link({
          from: '12',
          to: '10',
          type: 'blocks',
        });
      });

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'repos/acme/app/issues/12']);
      assert.deepStrictEqual(argsOf(calls, 1), ['api', '-X', 'POST', 'repos/acme/app/issues/10/dependencies/blocked_by', '--input', '-']);
      const secondBody = yield* bodyOf(calls, 1);
      assert.deepStrictEqual(secondBody, {
        issue_id: 9012,
      });
    });
  });

  it.effect('removes a blocks link by the id get_issue gave it', () => {
    return Effect.gen(function* () {
      const { calls } = yield* withTracker((tracker) => {
        return tracker.link({
          remove: LinkIdSchema.make('blocks:12:10'),
        });
      });

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'repos/acme/app/issues/12']);
      assert.deepStrictEqual(argsOf(calls, 1), ['api', '-X', 'DELETE', 'repos/acme/app/issues/10/dependencies/blocked_by/9012']);
    });
  });

  it.effect.each([
    {
      link: {
        from: '12',
        to: '10',
        type: 'duplicates',
      },
      problem: 'GitHub Issues links only as parent or blocks, not duplicates',
    },
    {
      link: {
        remove: LinkIdSchema.make('relates:12:10'),
      },
      problem: 'relates:12:10 is not the id of a GitHub sub-issue or blocks link',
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
