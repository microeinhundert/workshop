import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { pushTargetRule } from '#src/features/git/lib/push-target-rule.ts';
import { PushTargetOptionsSchema } from '#src/features/git/model/push-target.ts';
import { guardRule, judgeAll, noneRefused, reasonsOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch, type ScriptedRepositories } from '#tests/helpers/scripted-git.ts';

/**
 * The rule with the shared branches `develop`, `main` and `staging`, its head gate off: no forge is given.
 */
const RULE = guardRule(PushTargetOptionsSchema, pushTargetRule, {
  protectedBranches: ['develop', 'main', 'staging'],
});

/**
 * The rule with the default options: the default branch of the remote a push names is shared.
 */
const DEFAULT_RULE = guardRule(PushTargetOptionsSchema, pushTargetRule, {});

/**
 * The stand-in repository on a feature branch that tracks itself.
 */
const ON_FEATURE: ScriptedRepositories = {
  [WORK.repository]: {
    ...onBranch('feature/abc-1-x'),
    'config --get branch.feature/abc-1-x.merge': 'refs/heads/feature/abc-1-x',
    'config --get branch.feature/abc-1-x.remote': 'origin',
  },
};

layer(NodeServices.layer)('pushTargetRule refspecs', (it) => {
  it.effect('reads @ as HEAD and heads/<name> as the branch it names', () => {
    return Effect.gen(function* () {
      const onDevelop = {
        [WORK.repository]: onBranch('develop'),
      };

      const fromDevelop = yield* judgeAll(RULE, onDevelop, ['git push origin @', 'git push origin @:refs/heads/develop']);
      const fromFeature = yield* judgeAll(RULE, ON_FEATURE, ['git push origin HEAD:heads/develop', 'git push origin @:heads/main', 'git push origin +HEAD:heads/staging']);
      const passed = yield* judgeAll(RULE, ON_FEATURE, ['git push origin @', 'git push origin HEAD:heads/feature/abc-1-x']);

      assert.deepStrictEqual(reasonsOf(fromDevelop), Array.replicate('Blocked: this push writes to develop, a shared branch.', 2));
      assert.deepStrictEqual(reasonsOf(fromFeature), ['Blocked: this push writes to develop, a shared branch.', 'Blocked: this push writes to main, a shared branch.', 'Blocked: this push writes to staging, a shared branch.']);
      assert.isTrue(noneRefused(passed));
    });
  });

  it.effect('reads the positional remote over --repo, as git does', () => {
    return Effect.gen(function* () {
      const refused = yield* judgeAll(DEFAULT_RULE, ON_FEATURE, ['git push --repo=upstream origin develop', 'git push --repo upstream origin HEAD:develop']);
      const passed = yield* judgeAll(RULE, ON_FEATURE, ['git push --repo=origin main HEAD:refs/heads/feature/abc-1-x', 'git push --repo=origin']);

      assert.deepStrictEqual(reasonsOf(refused), Array.replicate('Blocked: this push writes to develop, a shared branch.', 2));
      assert.isTrue(noneRefused(passed));
    });
  });

  it.effect('refuses --all and --branches when git cannot list the local branches, saying so', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, ON_FEATURE, ['git push --all origin', 'git push --branches origin']);

      assert.deepStrictEqual(reasonsOf(answers), Array.replicate('Blocked: this push writes every local branch, and git did not list them, so whether it writes a shared branch is unknown.', 2));
    });
  });
});
