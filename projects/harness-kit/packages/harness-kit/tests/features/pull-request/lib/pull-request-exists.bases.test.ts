import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { pullRequestOf, stopWith, touchBranch } from '#tests/helpers/hand-off-checks.ts';
import { commitOn, existsAnswer, pushedBranch, sharedBranches } from '#tests/helpers/pull-request-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';

/**
 * A clone with the integration branch `epic/search` pushed (and pushed onto `staging` too, when it is merged by
 * staging), and a touched child branch of it with one commit.
 */
const epicChild = Effect.fnUntraced(function* (mergedByStaging: boolean) {
  const { root } = yield* sharedBranches;
  yield* pushedBranch(root, 'epic/search', 'develop');

  if (mergedByStaging) {
    yield* git(root, ['push', '--quiet', '--force', 'origin', 'epic/search:staging']);
    yield* git(root, ['fetch', '--quiet', 'origin']);
  }

  const stop = yield* stopWith(root);
  yield* touchBranch(root, 'feature/hap-4-filter', stop);
  yield* commitOn(root, 'filter.ts');

  return root;
});

/**
 * The PR-exists answer for a touched worktree copy with one commit of its own, cut from `feature/hap-1-x`, on a forge
 * with the given pull requests.
 */
const copyOf = Effect.fnUntraced(function* (copy: string, pullRequests: { readonly [head: string]: PullRequest }) {
  const { root } = yield* sharedBranches;
  yield* pushedBranch(root, 'feature/hap-1-x', 'develop');
  const stop = yield* stopWith(root);
  yield* touchBranch(root, copy, stop);
  yield* commitOn(root, 'copy.ts');

  return yield* existsAnswer(root, pullRequests);
});

layer(SESSION_STATE_LAYER)('pull request exists: bases and siblings', (it) => {
  it.effect(
    'an epic child targets the epic',
    () => {
      return Effect.gen(function* () {
        const root = yield* epicChild(false);

        const child = yield* existsAnswer(root);

        assert.include(blockText(child.decision), '--base epic/search');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an epic merged by staging still targets the epic',
    () => {
      return Effect.gen(function* () {
        const root = yield* epicChild(true);

        const merged = yield* existsAnswer(root);

        assert.include(blockText(merged.decision), '--base epic/search');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the epic itself is still asked',
    () => {
      return Effect.gen(function* () {
        const root = yield* epicChild(false);
        const epicStop = yield* stopWith(root);
        yield* git(root, ['checkout', '--quiet', 'epic/search']);
        yield* commitOn(root, 'epic-more.ts');
        yield* recordTouch(epicStop, root);

        const epic = yield* existsAnswer(root, {
          'feature/hap-4-filter': pullRequestOf('feature/hap-4-filter'),
        });

        assert.include(blockText(epic.decision), 'No pull request carries the commits of `epic/search`.');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an unmerged dependency is detected, and a later commit targets the dependency',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* sharedBranches;
        yield* pushedBranch(root, 'feature/hap-5-api', 'develop');
        const stop = yield* stopWith(root);
        yield* touchBranch(root, 'feature/hap-6-ui', stop);

        const nothingBeyond = yield* existsAnswer(root);

        yield* commitOn(root, 'ui.ts');
        const later = yield* existsAnswer(root);

        assert.strictEqual(nothingBeyond.decision._tag, 'Allow');
        assert.include(blockText(later.decision), '--base feature/hap-5-api');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a -2 or -12 worktree copy on its original’s commits passes',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* sharedBranches;
        yield* pushedBranch(root, 'feature/hap-1-x', 'develop');

        const pullRequests = {
          'feature/hap-1-x': pullRequestOf('feature/hap-1-x'),
        };

        const answers = yield* Effect.forEach(
          ['feature/hap-1-x-2', 'feature/hap-1-x-12'],
          Effect.fnUntraced(function* (copy: string) {
            const stop = yield* stopWith(root);
            yield* git(root, ['checkout', '--quiet', 'feature/hap-1-x']);
            yield* touchBranch(root, copy, stop);
            const { decision } = yield* existsAnswer(root, pullRequests);

            return decision._tag;
          }),
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(answers, ['Allow', 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a diverged copy is told to push to its sibling, a behind copy to merge first; a commit after an earlier pass still blocks',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* sharedBranches;
        yield* pushedBranch(root, 'feature/hap-1-x', 'develop');

        const pullRequests = {
          'feature/hap-1-x': pullRequestOf('feature/hap-1-x'),
        };

        const stop = yield* stopWith(root);
        yield* touchBranch(root, 'feature/hap-1-x-2', stop);

        const passed = yield* existsAnswer(root, pullRequests);

        yield* commitOn(root, 'copy.ts');
        const diverged = yield* existsAnswer(root, pullRequests);

        yield* git(root, ['checkout', '--quiet', 'feature/hap-1-x']);
        yield* commitOn(root, 'original.ts', '2026-01-03T10:00:00Z');
        yield* git(root, ['push', '--quiet', 'origin', 'feature/hap-1-x']);
        yield* git(root, ['fetch', '--quiet', 'origin']);
        yield* git(root, ['checkout', '--quiet', 'feature/hap-1-x-2']);
        const behind = yield* existsAnswer(root, pullRequests);

        assert.strictEqual(passed.decision._tag, 'Allow');
        assert.include(blockText(diverged.decision), 'git push origin HEAD:refs/heads/feature/hap-1-x');
        assert.notInclude(blockText(diverged.decision), 'git merge');
        assert.include(blockText(behind.decision), 'git merge refs/remotes/origin/feature/hap-1-x\ngit push origin HEAD:refs/heads/feature/hap-1-x');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a copy whose sibling has no pull request, or a merged or closed one, asks its own; so does an -onto- copy',
    () => {
      return Effect.gen(function* () {
        const open = {
          'feature/hap-1-x': pullRequestOf('feature/hap-1-x'),
        };

        const without = yield* copyOf('feature/hap-1-x-2', {});

        const merged = yield* copyOf('feature/hap-1-x-2', {
          'feature/hap-1-x': pullRequestOf('feature/hap-1-x', {
            state: 'merged',
          }),
        });

        const closed = yield* copyOf('feature/hap-1-x-2', {
          'feature/hap-1-x': pullRequestOf('feature/hap-1-x', {
            state: 'closed',
          }),
        });

        const onto = yield* copyOf('feature/hap-1-x-onto-release-3', open);

        assert.include(blockText(without.decision), 'open a draft pull request');
        assert.include(blockText(merged.decision), 'open a draft pull request');
        assert.include(blockText(closed.decision), 'open a draft pull request');
        assert.include(blockText(onto.decision), 'No pull request carries the commits of `feature/hap-1-x-onto-release-3`.');
        assert.notInclude(blockText(onto.decision), 'sibling');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
