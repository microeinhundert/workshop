import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { clonedRepository, commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { HOSTILE_BRANCHES, runPrintedPush, startBranch, touchedBranch } from '#tests/helpers/hostile-branches.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';
import { stopOutside, workSavedAnswer } from '#tests/helpers/work-saved-world.ts';

layer(SESSION_STATE_LAYER)('work-saved on a branch whose name a shell could read', (it) => {
  it.effect.each(HOSTILE_BRANCHES)(
    'prints a push of that branch alone, which runs nothing else, for $what: $name',
    ({ name }) => {
      return Effect.gen(function* () {
        const { origin, root } = yield* clonedRepository();
        const stop = yield* stopOutside(root);

        yield* startBranch(root, 'feature/x');
        yield* commitAll(root, 'Belongs to another branch', '2026-01-02T09:00:00Z');
        yield* touchedBranch(root, name, stop);
        const tip = yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');
        yield* git(root, ['checkout', '--quiet', 'main']);

        const decision = yield* workSavedAnswer(root);

        const run = yield* runPrintedPush(blockText(decision), {
          origin,
          root,
        });

        assert.deepStrictEqual(run, {
          pushed: [`refs/heads/${name} ${tip}`],
          ranName: false,
        });
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'prints the remote the options name as one word',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* clonedRepository();
        const stop = yield* stopOutside(root);

        yield* touchedBranch(root, 'feature/login', stop);
        yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');

        const decision = yield* workSavedAnswer(root, {
          protectedBranches: ['main'],
          remote: '../my backup.git',
        });

        assert.include(blockText(decision), "Push: git push -u '../my backup.git' HEAD");
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
