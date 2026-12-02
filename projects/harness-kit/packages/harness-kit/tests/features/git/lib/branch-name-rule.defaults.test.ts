import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Record } from 'effect';

import { branchNameRule } from '#src/features/git/lib/branch-name-rule.ts';
import { BranchNameOptionsSchema } from '#src/features/git/model/branch-name.ts';
import { bashIn, guardRule, inOrder, judge, readsOf, reasonOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch, REMOTE_HEAD, type ScriptedRepositories, type ScriptedRepository } from '#tests/helpers/scripted-git.ts';

/**
 * The rule with the default options.
 */
const RULE = guardRule(BranchNameOptionsSchema, branchNameRule, {});

/**
 * The stand-in repository on the given branch, whose `origin/HEAD` names `develop`, before its first commit since
 * `origin/develop`.
 */
const repositoryOn = (branch: string): ScriptedRepositories => {
  return {
    [WORK.repository]: {
      ...onBranch(branch),
      'rev-list --count origin/develop..HEAD': '0',
      'rev-parse --quiet --verify origin/develop^{commit}': 'c0ffee',
    },
  };
};

layer(NodeServices.layer)('branchNameRule defaults', (it) => {
  it.effect('shares by default only the default branch origin/HEAD names, counting a first commit from it', () => {
    return Effect.gen(function* () {
      const answers = yield* inOrder(['develop', 'main', 'staging'], (branch) => {
        return Effect.map(judge(RULE, repositoryOn(branch), bashIn('git commit -m wip')), reasonOf);
      });

      assert.deepStrictEqual(answers, [
        'Blocked: this commit would land on develop, a shared branch.',
        'Blocked: the branch name main does not follow <task type>/<issue key>-<slug>: it has no task-type prefix (chore, epic, feature, fix, refactor).',
        'Blocked: the branch name staging does not follow <task type>/<issue key>-<slug>: it has no task-type prefix (chore, epic, feature, fix, refactor).',
      ]);
    });
  });

  it.effect('shares by default only main, counting a first commit from origin/main, when origin/HEAD names no branch', () => {
    return Effect.gen(function* () {
      const answers = yield* inOrder(['main', 'no-type-here'], (branch) => {
        const repository: ScriptedRepository = {
          ...Record.remove(onBranch(branch), REMOTE_HEAD),
          'rev-list --count origin/main..HEAD': '0',
          'rev-parse --quiet --verify origin/main^{commit}': 'c0ffee',
        };

        return Effect.map(
          judge(
            RULE,
            {
              [WORK.repository]: repository,
            },
            bashIn('git commit -m wip'),
          ),
          reasonOf,
        );
      });

      assert.deepStrictEqual(answers, ['Blocked: this commit would land on main, a shared branch.', 'Blocked: the branch name no-type-here does not follow <task type>/<issue key>-<slug>: it has no task-type prefix (chore, epic, feature, fix, refactor).']);
    });
  });

  it.effect('shares main by default in a repository that holds refs of origin but has no origin remote configured', () => {
    return Effect.gen(function* () {
      const repository: ScriptedRepository = {
        ...Record.remove(Record.remove(onBranch('main'), REMOTE_HEAD), 'remote get-url origin'),
        'for-each-ref --count=1 --format=%(refname) refs/remotes/origin/': 'refs/remotes/origin/main',
      };

      const answer = yield* judge(
        RULE,
        {
          [WORK.repository]: repository,
        },
        bashIn('git commit -m wip'),
      );

      assert.strictEqual(reasonOf(answer), 'Blocked: this commit would land on main, a shared branch.');
    });
  });

  it.effect('reads the default branch once per commit, for both the shared branches and the base', () => {
    return Effect.gen(function* () {
      const reads = yield* readsOf(RULE, repositoryOn('no-type-here'), bashIn('git commit -m wip'));

      assert.strictEqual(
        Array.countBy(reads, (read) => {
          return read === REMOTE_HEAD;
        }),
        1,
      );
    });
  });
});
