import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { clonedRepository, commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { HOSTILE_BRANCHES, runPrintedPush, startBranch, taggedRepository, touchedBranch, UNPRINTABLE_BRANCHES } from '#tests/helpers/hostile-branches.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';
import { stopOutside, workSavedAnswer } from '#tests/helpers/work-saved-world.ts';

/**
 * A clone with a branch of the given name, touched by the session, that holds an unpushed commit, beside another
 * branch with one; `main` is checked out. Gives the branch's commit too.
 */
const unpushedBranch = Effect.fnUntraced(function* (name: string) {
  const { origin, root } = yield* taggedRepository;
  const stop = yield* stopOutside(root);

  yield* startBranch(root, 'feature/x');
  yield* commitAll(root, 'Belongs to another branch', '2026-01-02T09:00:00Z');
  yield* touchedBranch(root, name, stop);
  const tip = yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');
  yield* git(root, ['checkout', '--quiet', 'main']);

  return {
    origin,
    root,
    tip,
  };
});

layer(SESSION_STATE_LAYER)('work-saved on a branch whose name a shell or git could read otherwise', (it) => {
  it.effect.each(HOSTILE_BRANCHES)(
    'prints a push of that branch alone, which runs nothing else, for $what: $name',
    ({ name }) => {
      return Effect.gen(function* () {
        const { origin, root, tip } = yield* unpushedBranch(name);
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

  it.effect.each(UNPRINTABLE_BRANCHES)(
    'names the branch in no command and says what to do instead for $what',
    ({ name }) => {
      return Effect.gen(function* () {
        const { root } = yield* unpushedBranch(name);
        const decision = yield* workSavedAnswer(root);

        assert.notInclude(blockText(decision), name);
        assert.notInclude(blockText(decision), 'Push: git push');
        assert.include(blockText(decision), "Push: this branch's name holds characters that cannot be printed, so no command here can name it. Check it out, then run `git push -u origin HEAD`.");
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
