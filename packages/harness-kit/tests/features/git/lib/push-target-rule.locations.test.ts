import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Option } from 'effect';

import { Forge } from '#src/features/forge/model/forge.ts';
import { pushTargetRule } from '#src/features/git/lib/push-target-rule.ts';
import { PushTargetOptionsSchema } from '#src/features/git/model/push-target.ts';
import { ProjectSource } from '#src/features/project/model/project-settings.ts';
import { allRefused, bashIn, guardRule, inOrder, judge, judgeInProject, noneRefused, reasonOf, WORK } from '#tests/helpers/command-guards.ts';
import { sourceSettings } from '#tests/helpers/project-repositories.ts';
import { onBranch, type ScriptedRepositories } from '#tests/helpers/scripted-git.ts';
import { listingForge } from '#tests/helpers/stand-in-forge.ts';

/**
 * The rule with the default options.
 */
const RULE = guardRule(PushTargetOptionsSchema, pushTargetRule, {});

/**
 * Repositories on `develop`: the stand-in repository, a sibling, one below `$HOME`, and the stand-in repository again
 * by its git dir.
 */
const ON_DEVELOP: ScriptedRepositories = {
  '/home/agent/repository': onBranch('develop', '/home/agent/repository'),
  '/work/repository/.git': onBranch('develop'),
  '/work/repository/push-svc': onBranch('develop', '/work/repository/push-svc'),
  '/work/sibling': onBranch('develop', '/work/sibling'),
  [WORK.repository]: onBranch('develop'),
};

/**
 * A repository on `feature/abc-1-x`, which tracks `develop`, under the given `push.default` (none: git's default).
 */
const trackingDevelop = (pushDefault = Option.none<string>()): ScriptedRepositories => {
  const setting = Option.match(pushDefault, {
    onNone: Function.constant({}),
    onSome: (mode) => {
      return {
        'config --get push.default': mode,
      };
    },
  });

  return {
    [WORK.repository]: {
      ...onBranch('feature/abc-1-x'),
      ...setting,
      'config --get branch.feature/abc-1-x.merge': 'refs/heads/develop',
      'config --get branch.feature/abc-1-x.remote': 'origin',
    },
  };
};

/**
 * A catalog whose `web` kind deploys from `stage/*` and `release/*`: `shop` keeps the kind's list, `hotfixes` replaces
 * it with `hotfix/*`, and `plain` is of a kind without one.
 */
const CATALOG = {
  groups: {
    team: {},
  },
  kinds: {
    tool: {
      stack: 'node',
    },
    web: {
      deploy_branches: ['stage/*', 'release/*'],
      stack: 'node',
    },
  },
  projects: [
    {
      group: 'team',
      kind: 'web',
      name: 'shop',
    },
    {
      deploy_branches: ['hotfix/*'],
      group: 'team',
      kind: 'web',
      name: 'hotfixes',
    },
    {
      group: 'team',
      kind: 'tool',
      name: 'plain',
    },
  ],
};

/**
 * Whether pushes to the given branches pass as the named project's deploy branches, beside an open pull request for
 * their key: a deploy branch passes, any other branch with the key is refused.
 */
const deployPasses = Effect.fnUntraced(function* (project: string, branches: readonly string[]) {
  const { forge } = yield* listingForge([
    {
      head: 'feature/abc-1-x',
      number: 9,
    },
  ]);

  const judgeIn = judgeInProject(
    sourceSettings(
      ProjectSource.Catalog({
        catalog: CATALOG,
        label: 'the test catalog',
      }),
      project,
    ),
  );

  return yield* inOrder(branches, (branch) => {
    return judgeIn(RULE, trackingDevelop(), bashIn(`git push origin HEAD:refs/heads/${branch}`)).pipe(
      Effect.provideService(Forge, forge),
      Effect.map((answer) => {
        return answer === 'allow';
      }),
    );
  });
});

layer(NodeServices.layer)('pushTargetRule locations', (it) => {
  it.effect('refuses cd repo && git push and git -C repo from a folder of repositories, and cd ../sibling', () => {
    return Effect.gen(function* () {
      const fromParent = yield* inOrder(['cd repository && git push', 'git -C repository push'], (command) => {
        return judge(RULE, ON_DEVELOP, bashIn(command, '/work'));
      });

      const sibling = yield* judge(RULE, ON_DEVELOP, bashIn('cd ../sibling && git push'));

      assert.isTrue(allRefused([...fromParent, sibling]));
    });
  });

  it.effect('gives the cannot-place refusal to a bare push and a push of every branch in a loop, and passes the loop with -u origin HEAD or a deletion', () => {
    return Effect.gen(function* () {
      const bare = yield* judge(RULE, ON_DEVELOP, bashIn('for r in */; do (cd $r && git push); done', '/work'));
      const everyBranch = yield* judge(RULE, ON_DEVELOP, bashIn('for r in */; do (cd $r && git push --all origin); done', '/work'));

      const passed = yield* inOrder(['for r in */; do (cd $r && git push -u origin HEAD); done', 'for r in */; do (cd $r && git push origin --delete feature/abc-1-x); done'], (command) => {
        return judge(RULE, ON_DEVELOP, bashIn(command, '/work'));
      });

      assert.strictEqual(reasonOf(bare), 'Blocked: this push runs in a folder the guard cannot place, so which branch it writes is unknown.');
      assert.strictEqual(reasonOf(everyBranch), reasonOf(bare));
      assert.isTrue(noneRefused(passed));
    });
  });

  it.effect('places a push from the payload’s cwd', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, ON_DEVELOP, bashIn('git push', '/work/sibling'));

      assert.strictEqual(reasonOf(answer), 'Blocked: this push writes to develop, a shared branch.');
    });
  });

  it.effect('follows -C, cd after then, inside { }, after ||, inside bash -lc, pushd, if cd, a GIT_DIR prefix, an absolute cd after an unknown one, git -C on the push and cd under $HOME', () => {
    return Effect.gen(function* () {
      const answers = yield* inOrder(
        [
          'git -C repository/push-svc push',
          'if true; then cd repository && git push; fi',
          '{ cd repository && git push; }',
          'false || cd repository && git push',
          "bash -lc 'cd repository && git push'",
          'pushd repository && git push',
          'if cd repository; then git push; fi',
          'GIT_DIR=/work/repository/.git git push',
          'cd "$SOMEWHERE"; cd /work/repository && git push',
          'cd ~/repository && git push',
          'cd "$HOME/repository" && git push',
        ],
        (command) => {
          return Effect.map(judge(RULE, ON_DEVELOP, bashIn(command, '/work')), reasonOf);
        },
      );

      const fromInside = yield* judge(RULE, ON_DEVELOP, bashIn('cd "$(git rev-parse --show-toplevel)" && git push'));

      assert.deepStrictEqual(Array.dedupe(answers), ['Blocked: this push writes to develop, a shared branch.']);
      assert.notStrictEqual(fromInside, 'allow');
    });
  });

  it.effect('refuses a named branch that tracks develop under push.default=upstream, with and without -u, repointing it, and reads -c push.default on the push', () => {
    return Effect.gen(function* () {
      const answers = yield* inOrder(['git push origin feature/abc-1-x', 'git push -u origin feature/abc-1-x'], (command) => {
        return judge(RULE, trackingDevelop(Option.some('upstream')), bashIn(command));
      });

      const given = yield* judge(RULE, trackingDevelop(), bashIn('git -c push.default=upstream push origin feature/abc-1-x'));

      assert.isTrue(allRefused([...answers, given]));
      assert.include(answers[0], 'git branch --set-upstream-to=origin/feature/abc-1-x feature/abc-1-x');
    });
  });

  it.effect('passes HEAD under push.default=upstream and a named branch under the default push.default', () => {
    return Effect.gen(function* () {
      const head = yield* judge(RULE, trackingDevelop(Option.some('upstream')), bashIn('git push origin HEAD:refs/heads/feature/abc-1-x'));
      const named = yield* judge(RULE, trackingDevelop(), bashIn('git push origin feature/abc-1-x'));

      assert.deepStrictEqual([head, named], ['allow', 'allow']);
    });
  });

  it.effect('takes deploy branches from the project: the kind’s list, a project’s own list in its place, none for a kind without one or an unlisted repository', () => {
    return Effect.gen(function* () {
      const shop = yield* deployPasses('shop', ['stage/abc-1-x', 'release/abc-1-3-2', 'fix/abc-1-y']);
      const hotfixes = yield* deployPasses('hotfixes', ['hotfix/abc-1', 'stage/abc-1-x']);
      const plain = yield* deployPasses('plain', ['stage/abc-1-x']);
      const unlisted = yield* deployPasses('unknown', ['stage/abc-1-x']);

      assert.deepStrictEqual([shop, hotfixes, plain, unlisted], [[true, true, false], [true, false], [false], [false]]);
    });
  });
});
