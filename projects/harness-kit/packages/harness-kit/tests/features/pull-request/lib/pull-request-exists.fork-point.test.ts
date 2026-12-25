import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { stopWith, touchBranch } from '#tests/helpers/hand-off-checks.ts';
import { commitOn, existsAnswer, pushedBranch, sharedBranches } from '#tests/helpers/pull-request-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';

/**
 * A clone with `feature/hap-5-api` pushed, a touched child `feature/hap-6-ui` cut from it without a commit of its own,
 * and the parent then amended and force-pushed (a rebase rewrites its commits the same way); the child is checked out.
 */
const childOfAmendedParent = Effect.fnUntraced(function* () {
  const { root } = yield* sharedBranches;
  yield* pushedBranch(root, 'feature/hap-5-api', 'develop');
  const stop = yield* stopWith(root);
  yield* touchBranch(root, 'feature/hap-6-ui', stop);
  yield* git(root, ['checkout', '--quiet', 'feature/hap-5-api']);
  yield* git(root, ['commit', '--quiet', '--amend', '--message', 'Add api, amended']);
  yield* git(root, ['push', '--quiet', '--force', 'origin', 'feature/hap-5-api']);
  yield* git(root, ['fetch', '--quiet', 'origin']);
  yield* git(root, ['checkout', '--quiet', 'feature/hap-6-ui']);

  return root;
});

layer(SESSION_STATE_LAYER)('pull request exists: commits inherited from a rewritten parent', (it) => {
  it.effect(
    'a child with no commit of its own is not asked while the reflog of its parent has the old tip',
    () => {
      return Effect.gen(function* () {
        const root = yield* childOfAmendedParent();

        const { decision } = yield* existsAnswer(root);

        assert.strictEqual(decision._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a commit of its own on the child is still asked',
    () => {
      return Effect.gen(function* () {
        const root = yield* childOfAmendedParent();
        yield* commitOn(root, 'ui.ts', '2026-01-03T10:00:00Z');

        const { decision } = yield* existsAnswer(root);

        assert.include(blockText(decision), 'No pull request carries the commits of `feature/hap-6-ui`.');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'without a reflog (a fresh clone) it falls back to the commits beyond the bases and asks',
    () => {
      return Effect.gen(function* () {
        const root = yield* childOfAmendedParent();
        yield* git(root, ['reflog', 'expire', '--expire=all', '--all']);

        const { decision } = yield* existsAnswer(root);

        assert.include(blockText(decision), 'No pull request carries the commits of `feature/hap-6-ui`.');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
