import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, pipe, String } from 'effect';

import { Forge } from '#src/features/forge/model/forge.ts';
import { clonedRepository, commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { handOffRule, pullRequestForge, pullRequestOf, stopWith } from '#tests/helpers/hand-off-checks.ts';
import { HOSTILE_BRANCHES, runPrintedPush, startBranch, taggedRepository, touchedBranch, UNPRINTABLE_BRANCHES } from '#tests/helpers/hostile-branches.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { CURRENT, currentRequest, existsAnswer } from '#tests/helpers/pull-request-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';

/**
 * A clone with a branch of the given name, touched by the session, whose first commit is on origin and whose second is
 * not, beside an unpushed `feature/x`; `main` is checked out.
 */
const aheadOfOrigin = Effect.fnUntraced(function* (name: string) {
  const { origin, root } = yield* taggedRepository;
  const stop = yield* stopWith(root);

  yield* startBranch(root, 'feature/x');
  yield* commitAll(root, 'Belongs to another branch', '2026-01-02T08:00:00Z');
  yield* touchedBranch(root, name, stop);
  const pushed = yield* commitAll(root, 'Add the login form', '2026-01-02T09:00:00Z');
  yield* git(root, ['push', '--quiet', 'origin', `refs/heads/${name}:refs/heads/${name}`]);
  const tip = yield* commitAll(root, 'Check the password', '2026-01-02T10:00:00Z');
  yield* git(root, ['checkout', '--quiet', 'main']);

  return {
    origin,
    pushed,
    root,
    tip,
  };
});

/**
 * The currency check's block text where the forge gives the branch an open pull request with the given head and commit.
 */
const currencyText = Effect.fnUntraced(function* (root: string, branch: string, request: { readonly head: string; readonly headSha: string }) {
  const { forge } = yield* pullRequestForge({
    [branch]: currentRequest(request.headSha, {
      head: request.head,
    }),
  });

  const rule = yield* handOffRule('pull-request', CURRENT);
  const stop = yield* stopWith(root);
  const decision = yield* rule.run(stop).pipe(placedAt(root), Effect.provideService(Forge, forge));

  return blockText(decision);
});

layer(SESSION_STATE_LAYER)('pull-request on a branch whose name a shell could read', (it) => {
  it.effect.each(HOSTILE_BRANCHES)(
    'prints a push of that branch alone to its pull request, which runs nothing else, for $what: $name',
    ({ name }) => {
      return Effect.gen(function* () {
        const { origin, pushed, root, tip } = yield* aheadOfOrigin(name);

        const text = yield* currencyText(root, name, {
          head: name,
          headSha: pushed,
        });

        const run = yield* runPrintedPush(text, {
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

  it.effect.each([
    {
      head: 'heads/main',
    },
    {
      head: 'refs/tags/v9',
    },
    {
      head: '@',
    },
  ])(
    'pushes to the branch the forge names $head and to nothing else it could mean',
    ({ head }) => {
      return Effect.gen(function* () {
        const { origin, pushed, root, tip } = yield* aheadOfOrigin('feature/login');

        const text = yield* currencyText(root, 'feature/login', {
          head,
          headSha: pushed,
        });

        const run = yield* runPrintedPush(text, {
          origin,
          root,
        });

        assert.deepStrictEqual(run, {
          pushed: [`refs/heads/${head} ${tip}`],
          ranName: false,
        });
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect.each([
    {
      head: 'feature/login feature/x',
      what: 'a blank',
    },
    {
      head: 'owner:topic',
      what: 'a colon',
    },
    {
      head: '',
      what: 'nothing',
    },
    {
      head: 'a\tb',
      what: 'a tab',
    },
    {
      head: 'a\nPush: rm -rf ~',
      what: 'a line feed',
    },
    {
      head: 'feature/x\u202Ey',
      what: 'a change of direction',
    },
  ])(
    'prints no push to a head with $what in it, which is no branch a command here can name',
    ({ head }) => {
      return Effect.gen(function* () {
        const { pushed, root } = yield* aheadOfOrigin('feature/login');

        const text = yield* currencyText(root, 'feature/login', {
          head,
          headSha: pushed,
        });

        assert.notInclude(text, 'git push');
        assert.notInclude(text, '\nPush: rm');
        assert.include(text, 'no command here can name the branch to push to. `gh pr view 7 --json headRefName` shows it.');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect.each(UNPRINTABLE_BRANCHES)(
    'names a branch without a pull request, a worktree copy and its sibling in no command, and shows no character of it that is $what',
    ({ name }) => {
      return Effect.gen(function* () {
        const { root } = yield* taggedRepository;
        const stop = yield* stopWith(root);

        yield* startBranch(root, name);
        yield* commitAll(root, 'Add the login form', '2026-01-02T09:00:00Z');
        yield* git(root, ['push', '--quiet', 'origin', `refs/heads/${name}:refs/heads/${name}`]);
        yield* git(root, ['fetch', '--quiet', 'origin']);
        yield* touchedBranch(root, `${name}-2`, stop);
        yield* commitAll(root, 'Check the password', '2026-01-02T10:00:00Z');

        const sibling = yield* existsAnswer(root, {
          [name]: pullRequestOf(name),
        });

        const open = yield* existsAnswer(root);

        const copy = yield* currencyText(root, `${name}-2`, {
          head: name,
          headSha: 'c0ffee',
        });

        assert.include(blockText(sibling.decision), 'its name holds characters that cannot be printed, so no command here can name it: push `HEAD` to it by hand');
        assert.include(blockText(open.decision), 'No pull request carries the commits of `');
        assert.notInclude(blockText(sibling.decision) + blockText(open.decision) + copy, name);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'names such a branch in no createHint, whose quoting the kit does not know',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* clonedRepository();
        const stop = yield* stopWith(root);

        yield* touchedBranch(root, 'feature/$(id)', stop);
        yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');

        const { decision } = yield* existsAnswer(
          root,
          {},
          {
            body: false,
            currency: false,
            exists: {
              createHint: 'gh pr create --base {base} --head "{branch}"',
            },
          },
        );

        assert.include(blockText(decision), 'gh pr create --base main --head "<this branch>"');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  // Without the leading dash: the exists section asks git by the bare name, so it finds no such branch and is silent.
  it.effect.each(
    Array.filter(HOSTILE_BRANCHES, ({ name }) => {
      return !pipe(name, String.startsWith('-'));
    }),
  )(
    'prints a push to the sibling branch alone, which runs nothing else, for $what: $name',
    ({ name }) => {
      return Effect.gen(function* () {
        const { origin, root } = yield* taggedRepository;
        const stop = yield* stopWith(root);

        yield* startBranch(root, name);
        yield* commitAll(root, 'Add the login form', '2026-01-02T09:00:00Z');
        yield* git(root, ['push', '--quiet', 'origin', `refs/heads/${name}:refs/heads/${name}`]);
        yield* git(root, ['fetch', '--quiet', 'origin']);
        yield* touchedBranch(root, `${name}-2`, stop);
        const tip = yield* commitAll(root, 'Check the password', '2026-01-02T10:00:00Z');

        const { decision } = yield* existsAnswer(root, {
          [name]: pullRequestOf(name),
        });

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
});
