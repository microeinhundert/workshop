import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { commitSubjectRule } from '#src/features/git/lib/commit-subject-rule.ts';
import { COMMIT_SUBJECT_CONSTRUCTOR } from '#src/features/git/lib/guard-constructors.ts';
import { CommitSubjectOptionsSchema } from '#src/features/git/model/commit-subject.ts';
import { bashRan, guardRule, judge, reasonOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch, type ScriptedRepositories } from '#tests/helpers/scripted-git.ts';

/**
 * The rule with the default options.
 */
const RULE = guardRule(CommitSubjectOptionsSchema, commitSubjectRule, {});

/**
 * The stand-in repository on `feature/abc-1-add-login`, based on `origin/develop`, after a commit with the given
 * subject, the branch's earlier subjects being the given ones.
 */
const afterCommit = (subject: string, earlier: readonly string[]): ScriptedRepositories => {
  return {
    [WORK.repository]: {
      ...onBranch('feature/abc-1-add-login'),
      'log -1 --format=%s': subject,
      'log --no-merges --format=%s HEAD^ --not origin/develop': Array.join(earlier, '\n'),
      'symbolic-ref --quiet --short refs/remotes/origin/HEAD': 'origin/develop',
    },
  };
};

layer(NodeServices.layer)('commitSubjectRule', (it) => {
  it.effect('is silent for a command that does not commit, and judges only once the command ran', () => {
    return Effect.gen(function* () {
      const rule = yield* Effect.fromResult(COMMIT_SUBJECT_CONSTRUCTOR.requireRule({}));
      const other = yield* judge(RULE, afterCommit('ABC-1 - Add login', ['ABC-1 - Add login']), bashRan('git status'));

      assert.deepStrictEqual([other, rule.events], ['allow', ['PostToolUse']]);
    });
  });

  it.effect('passes the first commit of a branch', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, afterCommit('ABC-1 - Add the login form', []), bashRan('git commit -m "ABC-1 - Add the login form"'));

      assert.strictEqual(answer, 'allow');
    });
  });

  it.effect('does not count a subject only develop holds as a repeat', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, afterCommit('Bump the version', ['ABC-1 - Add the login form']), bashRan('git commit -m "Bump the version"'));

      assert.strictEqual(answer, 'allow');
    });
  });

  it.effect('passes a fixup', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, afterCommit('fixup! ABC-1 - Add the login form', ['ABC-1 - Add the login form']), bashRan('git commit --fixup HEAD'));

      assert.strictEqual(answer, 'allow');
    });
  });

  it.effect('objects to a repeated subject, also written through -F - <<EOF, asking for --amend', () => {
    return Effect.gen(function* () {
      const repositories = afterCommit('ABC-1 - Add the login form', ['ABC-1 - Add the login form']);
      const answer = yield* judge(RULE, repositories, bashRan('git commit -F - <<EOF\nABC-1 - Add the login form\nEOF'));

      assert.strictEqual(reasonOf(answer), 'The commit subject “ABC-1 - Add the login form” needs another wording: it repeats the subject of an earlier commit on this branch.');
      assert.include(answer, 'git commit --amend');
    });
  });

  it.effect('objects to a subject that only restates the branch’s identifier, with git -C . commit', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, afterCommit('ABC-1 add login', []), bashRan('git -C . commit -m "ABC-1 add login"'));

      assert.strictEqual(reasonOf(answer), 'The commit subject “ABC-1 add login” needs another wording: it only restates the branch’s issue identifier.');
    });
  });

  it.effect('is silent for a merge commit and outside a repository', () => {
    return Effect.gen(function* () {
      const merge = afterCommit('ABC-1 - Add the login form', ['ABC-1 - Add the login form']);

      const merging = yield* judge(
        RULE,
        {
          [WORK.repository]: {
            ...merge[WORK.repository],
            'rev-parse --quiet --verify HEAD^2^{commit}': 'c0ffee',
          },
        },
        bashRan('git commit --no-edit'),
      );

      const outside = yield* judge(RULE, {}, bashRan('git commit -m wip'));

      assert.deepStrictEqual([merging, outside], ['allow', 'allow']);
    });
  });
});
