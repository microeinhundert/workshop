import { assert, layer } from '@effect/vitest';
import { failing, withEnvironment } from '@microeinhundert/test-kit';
import { Duration, Effect, Option } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { stopWith, touchBranch } from '#tests/helpers/hand-off-checks.ts';
import { commitOn, CURRENT, currentAnswer, currentAnswerUnder, currentRequest, pushedWork } from '#tests/helpers/pull-request-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';
import { BANNER, withHangingCount, withUnreadCount } from '#tests/helpers/unread-counts.ts';

layer(SESSION_STATE_LAYER)('pull request current where git gives no count of the commits it lacks', (it) => {
  it.effect(
    'objects that it cannot tell whether they are pushed, with git’s words and the push, once per state',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();

        const answer = yield* currentAnswer(root, Option.some(currentRequest(head))).pipe(withUnreadCount());
        const again = yield* answer.run().pipe(withUnreadCount());

        assert.include(blockText(answer.decision), "Cannot tell whether `feature/hap-1-x`'s commits are pushed to pull request #7: git rev-list --count ");
        assert.include(blockText(answer.decision), `"${BANNER}"`);
        assert.include(blockText(answer.decision), 'git push origin HEAD:feature/hap-1-x');
        assert.strictEqual(again._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'objects the same where git refuses the count',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();

        const answer = yield* currentAnswer(root, Option.some(currentRequest(head))).pipe(withUnreadCount(failing('fatal: bad object')));

        assert.include(blockText(answer.decision), "Cannot tell whether `feature/hap-1-x`'s commits are pushed to pull request #7: git rev-list --count ");
        assert.include(blockText(answer.decision), 'it ended with an error');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'objects the same where the count does not end',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();

        const answer = yield* currentAnswer(root, Option.some(currentRequest(head))).pipe(withHangingCount(Duration.seconds(5)));

        assert.include(blockText(answer.decision), "Cannot tell whether `feature/hap-1-x`'s commits are pushed to pull request #7: git rev-list --count ");
        assert.include(blockText(answer.decision), 'had not finished after 5s');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'says so beside a stale body of the same pull request',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();

        const stale = currentRequest(head, {
          createdAt: '2026-01-02T09:00:00Z',
          editedAt: Option.none(),
        });

        const answer = yield* currentAnswer(root, Option.some(stale)).pipe(withUnreadCount());

        assert.include(blockText(answer.decision), 'The body of #7 predates its newest commit');
        assert.include(blockText(answer.decision), "Cannot tell whether `feature/hap-1-x`'s commits are pushed to pull request #7");
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'says so beside another branch that has no pull request',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();
        const stop = yield* stopWith(root);
        yield* touchBranch(root, 'feature/hap-2-y', stop);
        yield* commitOn(root, 'other.rb');

        const answer = yield* currentAnswerUnder(root, Option.some(currentRequest(head)), {
          body: false,
        }).pipe(withUnreadCount());

        assert.include(blockText(answer.decision), 'feature/hap-2-y');
        assert.include(blockText(answer.decision), 'gh pr create');
        assert.include(blockText(answer.decision), "Cannot tell whether `feature/hap-1-x`'s commits are pushed to pull request #7");
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'says nothing of it where the checks do not ask for the commits',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();

        const answer = yield* currentAnswerUnder(root, Option.some(currentRequest(head)), {
          ...CURRENT,
          currency: {
            checks: ['stale_body'],
          },
        }).pipe(withUnreadCount());

        assert.strictEqual(answer.decision._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
