import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { failing, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Duration, Effect } from 'effect';

import { recordTouch } from '#src/features/session/lib/touches.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';
import { BANNER, withHangingCount, withUnreadCount } from '#tests/helpers/unread-counts.ts';
import { stopOutside, touchedFeatureBranch, workSavedAnswer } from '#tests/helpers/work-saved-world.ts';

layer(SESSION_STATE_LAYER)('work-saved where git gives no count of the unpushed commits', (it) => {
  it.effect('objects that it cannot tell whether they are pushed, with git’s words, once per state', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;

      const first = yield* workSavedAnswer(root).pipe(withUnreadCount());
      const again = yield* workSavedAnswer(root).pipe(withUnreadCount());

      assert.include(blockText(first), "Cannot tell whether `feature/login`'s commits are pushed: git rev-list --count ");
      assert.include(blockText(first), `"${BANNER}"`);
      assert.include(blockText(first), 'Push: git push -u origin HEAD');
      assert.notInclude(blockText(first), 'only on this machine');
      assert.strictEqual(again._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('says so beside a changed file, and beside what another branch owes', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      yield* git(root, ['checkout', '--quiet', '-b', 'feature/other']);
      const stop = yield* stopOutside(root);
      yield* recordTouch(stop, root);
      yield* writeFiles(root, {
        'login.ts': 'export {};',
      });

      const decision = yield* workSavedAnswer(root).pipe(withUnreadCount());

      assert.include(blockText(decision), `\`feature/other\` in ${root} holds work that is only on this machine: 1 changed file(s) not committed.`);
      assert.include(blockText(decision), 'Commit the 1 changed file(s)');
      assert.include(blockText(decision), "Cannot tell whether `feature/other`'s commits are pushed");
      assert.include(blockText(decision), "Cannot tell whether `feature/login`'s commits are pushed");
    }).pipe(withEnvironment({}));
  });

  it.effect('objects the same where git refuses the count', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;

      const decision = yield* workSavedAnswer(root).pipe(withUnreadCount(failing('fatal: bad object')));

      assert.include(blockText(decision), "Cannot tell whether `feature/login`'s commits are pushed");
      assert.include(blockText(decision), 'fatal: bad object');
    }).pipe(withEnvironment({}));
  });

  it.effect('objects the same where the count does not end', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;

      const decision = yield* workSavedAnswer(root).pipe(withHangingCount(Duration.seconds(10)));

      assert.include(blockText(decision), "Cannot tell whether `feature/login`'s commits are pushed: git rev-list --count ");
      assert.include(blockText(decision), 'had not finished after 10s');
    }).pipe(withEnvironment({}));
  });

  it.effect('says nothing of it where the commits may stay local', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;

      const decision = yield* workSavedAnswer(root, {
        require: ['committed'],
      }).pipe(withUnreadCount());

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });
});
