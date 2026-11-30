import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Record, Struct, Tuple } from 'effect';

import { branchSwitchRule } from '#src/features/agents/lib/branch-switch-policy.ts';
import { BranchSwitchOptionsSchema } from '#src/features/agents/model/branch-switch.ts';
import { allRefused, bashFromAgentSession, bashFromSubagent, bashIn, guardRule, inOrder, judge, noneRefused, reasonOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch, type ScriptedRepository } from '#tests/helpers/scripted-git.ts';

/**
 * The rule with the default options: subagents may not switch.
 */
const RULE = guardRule(BranchSwitchOptionsSchema, branchSwitchRule, {});

/**
 * A repository at the given root where the given words name commits.
 */
const withRefs = (root: string, refs: readonly string[]): ScriptedRepository => {
  const commits = Record.fromEntries(
    Array.map(refs, (ref) => {
      return Tuple.make(`rev-parse --quiet --verify ${ref}^{commit}`, 'c0ffee');
    }),
  );

  return Struct.assign(onBranch('feature/abc-1-x', root), commits);
};

/**
 * The stand-in repository with `epic/other`, `develop`, the tag `v1` and `HEAD~0`, and `upstream-only` only as a remote
 * branch.
 */
const MAIN_REPOSITORY = {
  ...withRefs(WORK.repository, ['epic/other', 'develop', 'v1', 'HEAD~0']),
  'for-each-ref --format=%(refname) refs/remotes/*/upstream-only': 'refs/remotes/upstream/upstream-only',
};

/**
 * The stand-in repository, also from its folder `apps/web`, a sibling with `sibling-only` and one below `$HOME` with it
 * too.
 */
const REPOSITORIES = {
  '/home/agent/sibling': withRefs('/home/agent/sibling', ['sibling-only']),
  '/work/repository/apps/web': MAIN_REPOSITORY,
  '/work/sibling': withRefs('/work/sibling', ['sibling-only']),
  [WORK.repository]: MAIN_REPOSITORY,
};

/**
 * The answers to commands a subagent runs from the given folder (the stand-in repository unless named).
 */
const fromSubagent = Effect.fnUntraced(function* (commands: readonly string[], cwd: string = WORK.repository) {
  return yield* inOrder(commands, (command) => {
    return judge(RULE, REPOSITORIES, bashFromSubagent(command, 'general-purpose', cwd));
  });
});

layer(NodeServices.layer)('branchSwitchRule', (it) => {
  it.effect('refuses a checkout of a branch, a tag or a commit and every option that moves HEAD', () => {
    return Effect.gen(function* () {
      const answers = yield* fromSubagent(
        Array.map(['epic/other', 'develop', 'v1', '-b x', '-B x', '--detach', '--orphan x', '-b evil --', '-bevil', '-', '-q -', '-qb x', '-tb x', '-fb x', '-qB x', 'HEAD~0'], (rest) => {
          return `git checkout ${rest}`;
        }),
      );

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses a switch chained after file restores, with redirects, after a comment and across a line continuation', () => {
    return Effect.gen(function* () {
      const answers = yield* fromSubagent(['git checkout -- a.txt && git checkout develop', 'git checkout develop > /dev/null 2>&1', 'git checkout develop >log.txt', '# note\ngit checkout develop', 'git checkout \\\n  develop']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses git switch, also behind -C, after cd and in a zsh wrapper', () => {
    return Effect.gen(function* () {
      const answers = yield* fromSubagent(['git switch develop', 'git -C ../sibling switch main', 'cd apps/web && git checkout develop', "zsh -ic 'git checkout develop'"]);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses a branch only a sibling has, reached through -C, cd or ~', () => {
    return Effect.gen(function* () {
      const answers = yield* fromSubagent(['git -C ../sibling checkout sibling-only', 'cd ../sibling && git checkout sibling-only', 'cd ~/sibling && git checkout sibling-only']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('judges a checkout where it runs after a subshell, a substitution, a pipe and two cds', () => {
    return Effect.gen(function* () {
      const answers = yield* fromSubagent(['(cd ../sibling); git checkout develop', '$(cd ../sibling) && git checkout develop', 'cd ../sibling | git checkout develop', 'cd ../sibling && cd ../repository && git checkout develop']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses a remote-only branch and a branch an expansion names', () => {
    return Effect.gen(function* () {
      const answers = yield* fromSubagent(['git checkout upstream-only', 'git checkout "$(git rev-parse --abbrev-ref HEAD@{1})"', 'git checkout "$BRANCH"']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('passes file restores, also after a tree-ish or with options and redirects', () => {
    return Effect.gen(function* () {
      const answers = yield* fromSubagent([
        'git checkout -- a.txt',
        'git checkout a.txt',
        'git checkout epic/other -- a.txt',
        'git checkout HEAD -- a.txt',
        'git checkout -f a.txt',
        'git checkout -- a.txt > /dev/null',
        'git checkout -q a.txt',
        'git checkout --ours a.txt',
      ]);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes a word that is no ref where the checkout runs: -C sibling and a subshell that moves there', () => {
    return Effect.gen(function* () {
      const answers = yield* fromSubagent(['git -C ../sibling checkout epic/other', '(cd ../sibling && git checkout epic/other)']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes git status, diff and worktree list, echo and grep mentions and a heredoc commit message', () => {
    return Effect.gen(function* () {
      const answers = yield* fromSubagent(['git status', 'git diff', 'git worktree list', "echo 'git checkout develop'", "grep -r 'git switch' .", 'git commit -F - <<EOF\ngit checkout develop\nEOF']);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('passes the main session and an --agent session, and names the agent when it refuses', () => {
    return Effect.gen(function* () {
      const main = yield* judge(RULE, REPOSITORIES, bashIn('git checkout develop'));
      const agentSession = yield* judge(RULE, REPOSITORIES, bashFromAgentSession('git checkout develop', 'Explore'));
      const [refused] = yield* fromSubagent(['git switch develop']);

      assert.deepStrictEqual([main, agentSession], ['allow', 'allow']);
      assert.strictEqual(reasonOf(refused ?? ''), 'Blocked: git switch from the general-purpose agent switches the branch of the checkout the session shares.');
      assert.include(refused, 'EnterWorktree');
    });
  });

  it.effect('refuses every caller with forbid all and none with forbid none', () => {
    return Effect.gen(function* () {
      const all = guardRule(BranchSwitchOptionsSchema, branchSwitchRule, {
        forbid: 'all',
      });

      const none = guardRule(BranchSwitchOptionsSchema, branchSwitchRule, {
        forbid: 'none',
      });

      const main = yield* judge(all, REPOSITORIES, bashIn('git switch develop'));
      const subagent = yield* judge(none, REPOSITORIES, bashFromSubagent('git switch develop', 'general-purpose'));

      assert.deepStrictEqual([main === 'allow', subagent], [false, 'allow']);
    });
  });
});
