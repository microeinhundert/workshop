import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Function, Option, pipe, type Schema } from 'effect';

import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { AccountIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { argsOf, ghFailure, ghJson, type GhReply, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';
import { utcTime } from '#tests/helpers/utc-time.ts';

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
 * Runs an effect with the stand-in tracker on a scripted `gh` that answers every call with the given reply.
 */
const withTracker = <Success, Failure>(reply: Effect.Effect<GhReply, Schema.SchemaError>, use: (tracker: Tracker['Service']) => Effect.Effect<Success, Failure>) => {
  return runOnScriptedGh(Function.constant(reply), TRACKER, Tracker.use(use));
};

/**
 * Reads the comments of the issue of the given key.
 */
const commentsOf = (key: string) => {
  return (tracker: Tracker['Service']) => {
    return tracker.getComments({
      key,
    });
  };
};

/**
 * A comment as GitHub's REST API lists it, by the account of the given login, or by a deleted account (`null`).
 */
const restComment = (login: null | string, body: string, createdAt: string) => {
  return {
    author_association: 'MEMBER',
    body,
    created_at: createdAt,
    html_url: 'https://github.com/acme/app/issues/12#issuecomment-1',
    id: 1,
    updated_at: createdAt,
    user: pipe(
      Option.fromNullOr(login),
      Option.map((known) => {
        return {
          login: known,
          type: 'User',
        };
      }),
      Option.getOrNull,
    ),
  };
};

describe('GitHub issue comments', () => {
  it.effect('reads every page of the comments on an issue, oldest first, with their author and time', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker(ghJson([[restComment('ada', 'Looks **good**.', '2026-11-03T09:00:00Z')], [restComment(null, 'Done.', '2026-11-04T10:00:00Z')]]), commentsOf('#12'));

      assert.deepStrictEqual(argsOf(calls, 0), ['api', 'repos/acme/app/issues/12/comments', '--paginate', '--slurp']);
      assert.deepStrictEqual(result, {
        comments: [
          {
            author: Option.some({
              accountId: AccountIdSchema.make('ada'),
              name: 'ada',
            }),
            bodyMd: 'Looks **good**.',
            createdAt: yield* utcTime('2026-11-03T09:00:00Z'),
          },
          {
            author: Option.none(),
            bodyMd: 'Done.',
            createdAt: yield* utcTime('2026-11-04T10:00:00Z'),
          },
        ],
      });
    });
  });

  it.effect('says an issue GitHub does not have is not found', () => {
    return Effect.gen(function* () {
      const { result } = yield* withTracker(ghFailure(1, 'gh: Not Found (HTTP 404)'), (tracker) => {
        return Effect.flip(commentsOf('12')(tracker));
      });

      assert.deepStrictEqual([result._tag, result.message], ['ExternalNotFound', 'gh get_comments: not found: gh: Not Found (HTTP 404)']);
    });
  });

  it.effect('refuses a key that is not an issue number without calling gh', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* withTracker(ghJson([]), (tracker) => {
        return Effect.flip(commentsOf('T-1')(tracker));
      });

      assert.deepStrictEqual([result._tag, result.message, calls], ['ExternalRefused', 'gh get_comments: refused (invalid): T-1 is not a GitHub issue number', []]);
    });
  });

  it.effect('lists get_comments among its operations', () => {
    return Effect.gen(function* () {
      const { result } = yield* withTracker(ghJson(null), (tracker) => {
        return tracker.capabilities({});
      });

      assert.includeMembers([...result.operations], ['get_comments']);
    });
  });
});
