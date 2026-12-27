import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { failing, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Duration, Effect, String } from 'effect';

import { recordTouch } from '#src/features/session/lib/touches.ts';
import { clonedRepository, commitAll } from '#tests/helpers/git-repositories.ts';
import { touchedBranch } from '#tests/helpers/hostile-branches.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';
import { BANNER, FLOOD, FLOOD_LIMIT, FLOOD_ORDER, withHangingCount, withoutCount, withUnreadCount } from '#tests/helpers/unread-git-counts.ts';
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

  it.effect('gives one line of git’s words, cut and without control characters, however much git prints', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;

      const decision = yield* workSavedAnswer(root).pipe(withUnreadCount(FLOOD));

      assert.isBelow(blockText(decision).length, FLOOD_LIMIT);
      assert.notInclude(blockText(decision), FLOOD_ORDER);
      assert.notInclude(blockText(decision), '\u001B');
      assert.include(blockText(decision), '[…]');
    }).pipe(withEnvironment({}));
  });

  it.effect('names a branch with a backtick in a span the backtick does not end', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      yield* git(root, ['checkout', '--quiet', '-b', 'feature/a`b']);
      const stop = yield* stopOutside(root);
      yield* recordTouch(stop, root);
      yield* writeFiles(root, {
        'login.ts': 'export {};',
      });

      const decision = yield* workSavedAnswer(root).pipe(withUnreadCount());

      assert.include(blockText(decision), `\`\`feature/a\`b\`\` in ${root} holds work`);
      assert.include(blockText(decision), "Cannot tell whether ``feature/a`b``'s commits are pushed");
    }).pipe(withEnvironment({}));
  });

  it.effect('objects again once git gives another reason, and not to the same one', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;

      const first = yield* workSavedAnswer(root).pipe(withUnreadCount());
      const other = yield* workSavedAnswer(root).pipe(withUnreadCount(failing('fatal: bad object')));
      const again = yield* workSavedAnswer(root).pipe(withUnreadCount(failing('fatal: bad object')));

      assert.deepStrictEqual([first._tag, other._tag, again._tag], ['BlockStop', 'BlockStop', 'Allow']);
    }).pipe(withEnvironment({}));
  });

  it.effect('gives git’s words, and objects again to others, where the name of the branch alone fills a line', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      const stop = yield* stopOutside(root);
      const segment = String.repeat('x', 200);
      yield* touchedBranch(root, `${segment}/${segment}/${segment}`, stop);
      yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');

      const first = yield* workSavedAnswer(root).pipe(withUnreadCount(failing('fatal: bad object')));
      const other = yield* workSavedAnswer(root).pipe(withUnreadCount(failing('fatal: out of memory')));

      assert.include(blockText(first), 'fatal: bad object');
      assert.include(blockText(other), 'fatal: out of memory');
    }).pipe(withEnvironment({}));
  });

  it.effect('asks for no count, and says nothing of it, where the commits may stay local', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;

      const decision = yield* workSavedAnswer(root, {
        require: ['committed'],
      }).pipe(withoutCount);

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });
});
