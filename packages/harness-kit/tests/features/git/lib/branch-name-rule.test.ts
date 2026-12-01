import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Predicate } from 'effect';

import { branchNameRule } from '#src/features/git/lib/branch-name-rule.ts';
import { BranchNameOptionsSchema } from '#src/features/git/model/branch-name.ts';
import { allRefused, bashIn, failureWithoutGit, guardRule, inOrder, judge, judgeAll, noneRefused, reasonOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch, type ScriptedRepositories, type ScriptedRepository } from '#tests/helpers/scripted-git.ts';

/**
 * The rule with the default options.
 */
const RULE = guardRule(BranchNameOptionsSchema, branchNameRule, {});

/**
 * A repository on a branch without commits of its own since `origin/develop`.
 */
const firstCommitOn = (branch: string, root = WORK.repository): ScriptedRepository => {
  return {
    ...onBranch(branch, root),
    'rev-list --count origin/develop..HEAD': '0',
    'rev-parse --quiet --verify origin/develop^{commit}': 'c0ffee',
  };
};

/**
 * The stand-in repository on the given branch, before its first commit.
 */
const repositoryOn = (branch: string): ScriptedRepositories => {
  return {
    [WORK.repository]: firstCommitOn(branch),
  };
};

layer(NodeServices.layer)('branchNameRule', (it) => {
  it.effect('passes conventional names, worktree copies and per-target copies on their first commit', () => {
    return Effect.gen(function* () {
      const answers = yield* inOrder(['feature/abc-1-x', 'feature/abc-1-x-4', 'feature/abc-1-x-onto-release-3-2'], (branch) => {
        return judge(RULE, repositoryOn(branch), bashIn('git commit -m "Add the thing"'));
      });

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('refuses an owner prefix, a missing task type, a missing issue key, an uppercase key and an underscore, naming each fault', () => {
    return Effect.gen(function* () {
      const answers = yield* inOrder(['someone-tool/abc-1-x', 'abc-13011-no-task-type', 'chore/no-issue-key-here', 'chore/ABC-13011-shouting', 'chore/abc-13011-under_score'], (branch) => {
        return Effect.map(judge(RULE, repositoryOn(branch), bashIn('git commit -m wip')), reasonOf);
      });

      assert.deepStrictEqual(answers, [
        'Blocked: the branch name someone-tool/abc-1-x does not follow <task type>/<issue key>-<slug>: its prefix someone-tool is not a task type (chore, epic, feature, fix, refactor).',
        'Blocked: the branch name abc-13011-no-task-type does not follow <task type>/<issue key>-<slug>: it has no task-type prefix (chore, epic, feature, fix, refactor).',
        'Blocked: the branch name chore/no-issue-key-here does not follow <task type>/<issue key>-<slug>: its slug no-issue-key-here does not open with a lowercased issue key, such as abc-123.',
        'Blocked: the branch name chore/ABC-13011-shouting does not follow <task type>/<issue key>-<slug>: its slug ABC-13011-shouting does not open with a lowercased issue key, such as abc-123.',
        'Blocked: the branch name chore/abc-13011-under_score does not follow <task type>/<issue key>-<slug>: its slug abc-13011-under_score holds characters other than lowercase letters, digits and single hyphens.',
      ]);
    });
  });

  it.effect('still refuses a rename chained before the commit, since the hook judges the branch as it is, and says to rename first', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, repositoryOn('abc-1-no-type'), bashIn('git branch -m feature/abc-1-x && git commit -m wip'));

      assert.include(answer, 'git branch -m <task type>/<issue key>-<slug>, then commit as a separate command');
    });
  });

  it.effect('passes a branch with commits of its own and a repository with no base to count from', () => {
    return Effect.gen(function* () {
      const withCommits = yield* judge(
        RULE,
        {
          [WORK.repository]: {
            ...firstCommitOn('no-type-here'),
            'rev-list --count origin/develop..HEAD': '3',
          },
        },
        bashIn('git commit -m wip'),
      );

      const withoutBase = yield* judge(
        RULE,
        {
          [WORK.repository]: onBranch('no-type-here'),
        },
        bashIn('git commit -m wip'),
      );

      assert.deepStrictEqual([withCommits, withoutBase], ['allow', 'allow']);
    });
  });

  it.effect('passes release names, configured deploy branches and exempt patterns', () => {
    return Effect.gen(function* () {
      const rule = guardRule(BranchNameOptionsSchema, branchNameRule, {
        deployBranches: ['stage/*', 'hotfix/*'],
      });

      const answers = yield* inOrder(['release-3-2', 'stage/abc-1-x', 'hotfix/3-2-1'], (branch) => {
        return judge(rule, repositoryOn(branch), bashIn('git commit -m wip'));
      });

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('refuses a commit on each configured shared branch', () => {
    return Effect.gen(function* () {
      const rule = guardRule(BranchNameOptionsSchema, branchNameRule, {
        protectedBranches: ['develop', 'main', 'staging'],
      });

      const answers = yield* inOrder(['develop', 'main', 'staging'], (branch) => {
        return Effect.map(judge(rule, repositoryOn(branch), bashIn('git commit -m wip')), reasonOf);
      });

      assert.deepStrictEqual(answers, ['Blocked: this commit would land on develop, a shared branch.', 'Blocked: this commit would land on main, a shared branch.', 'Blocked: this commit would land on staging, a shared branch.']);
    });
  });

  it.effect('refuses a commit wrapped in zsh -ic', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, repositoryOn('develop'), bashIn("zsh -ic 'git commit -m wip'"));

      assert.strictEqual(reasonOf(answer), 'Blocked: this commit would land on develop, a shared branch.');
    });
  });

  it.effect('refuses a commit after an element assignment whose subscript holds blanks, a[i + 1]=w git commit', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, repositoryOn('develop'), bashIn('a[i + 1]=w git commit -m wip'));

      assert.strictEqual(reasonOf(answer), 'Blocked: this commit would land on develop, a shared branch.');
    });
  });

  it.effect('passes git status on a shared branch and a commit in a folder that does not exist', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, repositoryOn('develop'), ['git status', 'git -C /somewhere/else commit -m wip']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes a commit on a shared branch after a branch is opened in the same && chain with switch -c, checkout -b or switch --create', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, repositoryOn('develop'), ['git switch -c feature/abc-1-x && git commit -m wip', 'git checkout -b feature/abc-1-x && git commit -m wip', 'git switch --create feature/abc-1-x && git add . && git commit -m wip']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('refuses when ; or || breaks the chain, the opener is only echoed, runs in the background, points elsewhere or comes after the commit', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(
        RULE,
        {
          ...repositoryOn('develop'),
          '/tmp/other': onBranch('develop', '/tmp/other'),
        },
        [
          'git switch -c feature/abc-1-x; git commit -m wip',
          'git switch -c feature/abc-1-x || git commit -m wip',
          'echo git switch -c feature/abc-1-x; git commit -m wip',
          'git switch -c feature/abc-1-x & git commit -m wip',
          'git -C /tmp/other switch -c feature/abc-1-x && git commit -m wip',
          'git --git-dir=/tmp/other/.git switch -c feature/abc-1-x && git commit -m wip',
          'git --work-tree /tmp/other switch -c feature/abc-1-x && git commit -m wip',
          'git commit -m wip && git switch -c feature/abc-1-x',
        ],
      );

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('passes during a merge, on a detached HEAD and outside a repository', () => {
    return Effect.gen(function* () {
      const merging = yield* judge(
        RULE,
        {
          [WORK.repository]: {
            ...onBranch('develop'),
            'rev-parse --quiet --verify MERGE_HEAD^{commit}': 'c0ffee',
          },
        },
        bashIn('git commit --no-edit'),
      );

      const detached = yield* judge(
        RULE,
        {
          [WORK.repository]: {
            'remote get-url origin': 'git@forge.example:team/app.git',
          },
        },
        bashIn('git commit -m wip'),
      );

      const outside = yield* judge(RULE, {}, bashIn('git commit -m wip'));

      assert.deepStrictEqual([merging, detached, outside], ['allow', 'allow', 'allow']);
    });
  });

  it.effect('passes prose: a quoted echo, a backticked commit and a heredoc body', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, repositoryOn('develop'), ["echo 'git commit -m wip'", 'echo `git commit -m wip` is how', 'cat > notes.md <<EOF\ngit commit -m wip\nEOF']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('follows cd, -C, if, $HOME, a substitution, a loop, bash -c, pushd and an absolute cd after an unknown one onto the shared branch', () => {
    return Effect.gen(function* () {
      const repositories = {
        '/home/agent/repository': onBranch('develop', '/home/agent/repository'),
        [WORK.repository]: onBranch('develop'),
      };

      const fromParent = yield* inOrder(
        [
          'cd repository && git commit -m wip',
          'git -C repository commit -m wip',
          'if true; then cd repository && git commit -m wip; fi',
          'cd "$HOME/repository" && git commit -m wip',
          "bash -c 'cd repository && git commit -m wip'",
          'pushd repository && git commit -m wip',
          'cd $TMPDIR; cd /work/repository && git commit -m wip',
        ],
        (command) => {
          return judge(RULE, repositories, bashIn(command, '/work'));
        },
      );

      const fromInside = yield* judgeAll(RULE, repositories, ['cd "$(git rev-parse --show-toplevel)" && git commit -m wip', 'for r in */; do (cd $r && git commit -m wip); done']);

      assert.isTrue(allRefused([...fromParent, ...fromInside]));
    });
  });

  it.effect('passes the same -C on opener and commit, a scratch repository, the documented no-track opener, -C x against -C ./x and an unknown folder from outside a repository', () => {
    return Effect.gen(function* () {
      const repositories = {
        '/work/scratch': {
          'rev-parse --show-toplevel': '/work/scratch',
          'symbolic-ref --quiet --short HEAD': 'main',
        },
        [WORK.repository]: onBranch('develop'),
      };

      const answers = yield* inOrder(
        [
          'git -C repository switch -c feature/abc-1-x && git -C repository commit -m wip',
          'git -C scratch commit -m wip',
          'cd repository && git switch -c feature/abc-1-x --no-track origin/develop && git commit -m wip',
          'git -C repository switch -c feature/abc-1-x && git -C ./repository commit -m wip',
          'cd "$(pwd -P)" && git commit -m wip',
        ],
        (command) => {
          return judge(RULE, repositories, bashIn(command, '/work'));
        },
      );

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('places the command from the payload’s cwd, not the hook’s own folder', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(
        RULE,
        {
          '/elsewhere/project': onBranch('develop', '/elsewhere/project'),
        },
        bashIn('git commit -m wip', '/elsewhere/project'),
      );

      assert.strictEqual(reasonOf(answer), 'Blocked: this commit would land on develop, a shared branch.');
    });
  });

  it.effect('still refuses a commit on develop in a line it cannot read completely', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, repositoryOn('develop'), bashIn('git commit -m wip; echo "unterminated'));

      assert.include(answer, 'Blocked: this commit would land on develop, a shared branch.');
    });
  });

  it.effect('fails, for its closed fail mode to refuse, when git gives no answer, naming the read', () => {
    return Effect.gen(function* () {
      const failure = yield* failureWithoutGit(RULE, bashIn('git commit -m wip'));

      assert.isTrue(Predicate.isTagged(failure, 'GitReadFailed'));
      assert.include(failure.message, 'gave no answer: timed out');
    });
  });
});
