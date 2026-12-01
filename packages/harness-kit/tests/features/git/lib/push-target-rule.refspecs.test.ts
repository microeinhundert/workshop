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
});
