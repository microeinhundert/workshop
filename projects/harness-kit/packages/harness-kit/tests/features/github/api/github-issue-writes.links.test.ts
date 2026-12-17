import { assert, describe, it } from '@effect/vitest';
import { Effect, pipe, String } from 'effect';

import { LinkIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { bodyOf, withTracker } from '#tests/helpers/github-issues-tracker.ts';
import { argsOf } from '#tests/helpers/scripted-gh.ts';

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
