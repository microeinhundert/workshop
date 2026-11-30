import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Predicate } from 'effect';

import { stashSafetyRule } from '#src/features/git/lib/stash-safety-policy.ts';
import { StashSafetyOptionsSchema } from '#src/features/git/model/stash-safety.ts';
import { allRefused, bashIn, failureWithoutGit, guardRule, judge, judgeAll, noneRefused, reasonOf, reasonsOf, WORK } from '#tests/helpers/command-guards.ts';
import { onBranch, type ScriptedRepositories, type ScriptedRepository } from '#tests/helpers/scripted-git.ts';

/**
 * The rule with the default options.
 */
const RULE = guardRule(StashSafetyOptionsSchema, stashSafetyRule, {});

/**
 * A main checkout at the given root whose stash holds the given number of entries.
 */
const withStash = (entries: number, root = WORK.repository): ScriptedRepository => {
  return {
    ...onBranch('feature/abc-1-x', root),
    'rev-parse --path-format=absolute --git-dir --git-common-dir': `${root}/.git\n${root}/.git`,
    'stash list': Array.join(
      Array.makeBy(entries, (index) => {
        return `stash@{${index}}: WIP on feature/abc-1-x`;
      }),
      '\n',
    ),
  };
};

/**
 * The stand-in repository with two stash entries, and another repository beside it.
 */
const TWO_ENTRIES: ScriptedRepositories = {
  '/tmp/x/.git': withStash(1, '/tmp/x'),
  '/work/elsewhere': withStash(3, '/work/elsewhere'),
  [WORK.repository]: withStash(2),
};

layer(NodeServices.layer)('stashSafetyRule', (it) => {
  it.effect('refuses pop, drop and clear, with an entry, after an option and quoted', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, TWO_ENTRIES, ['git stash pop', 'git stash drop', 'git stash clear', 'git stash pop stash@{2}', 'git stash drop stash@{0}', 'git stash --quiet drop', 'git stash "pop"', "git stash 'drop'"]);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses stash branch with and without an entry', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, TWO_ENTRIES, ['git stash branch rescue', 'git stash branch rescue stash@{0}']);

      assert.isTrue(allRefused(answers));
    });
  });

  it.effect('refuses a stash of another repository named by -C or --git-dir', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, TWO_ENTRIES, ['git -C ../elsewhere stash pop', 'git --git-dir=/tmp/x/.git stash drop']);

      assert.deepStrictEqual(reasonsOf(answers), [
        'Blocked: git stash pop applies the newest entry and drops it. This main checkout shares its stack with every worktree of the repository, which holds 3 entries.',
        'Blocked: git stash drop deletes an entry for good. This main checkout shares its stack with every worktree of the repository, which holds 1 entry.',
      ]);
    });
  });

  it.effect('refuses the pop after a push in cd x && git stash push …; git stash pop', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, TWO_ENTRIES, bashIn('cd repository && git stash push -m wip; git stash pop', '/work'));

      assert.notStrictEqual(answer, 'allow');
    });
  });

  it.effect('passes the stash commands that keep entries, other git commands and a wrapper around an unrelated command', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, TWO_ENTRIES, [
        'git stash list',
        'git stash show -p',
        'git stash',
        'git stash push -m wip',
        'git stash push -- a.txt',
        'git stash save wip',
        'git stash apply',
        'git stash apply stash@{0}',
        'git push origin HEAD',
        'git reset --hard',
        "sh -c 'npm test'",
      ]);

      assert.isTrue(noneRefused(answers));
    });
  });

  it.effect('reads a heredoc commit quoting the pop as inert and refuses a real drop after a heredoc', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, TWO_ENTRIES, ['git commit -F - <<EOF\ngit stash pop\nEOF', 'git commit -F - <<EOF\nwip\nEOF\ngit stash drop']);

      assert.deepStrictEqual([answers[0], answers[1] === 'allow'], ['allow', false]);
    });
  });

  it.effect('is not disarmed by a here-string or a quoted <<, and the body of a quoted heredoc delimiter still fences', () => {
    return Effect.gen(function* () {
      const refused = yield* judgeAll(RULE, TWO_ENTRIES, ['cat <<< "x" && git stash pop', 'echo "a << b" && git stash pop']);
      const fenced = yield* judge(RULE, TWO_ENTRIES, bashIn('git commit -F - <<\\EOF\ngit stash pop\nEOF'));

      assert.isTrue(allRefused(refused));
      assert.strictEqual(fenced, 'allow');
    });
  });

  it.effect('reads a backticked pop in prose as inert and refuses a real pop after the documentation', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, TWO_ENTRIES, ['git commit -m "never `git stash pop` here"', 'git commit -m "never `git stash pop` here" && git stash pop']);

      assert.deepStrictEqual([answers[0], answers[1] === 'allow'], ['allow', false]);
    });
  });

  it.effect('refuses a -C target outside any repository and a --git-dir target, saying it cannot read from here', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, TWO_ENTRIES, ['git -C /tmp/nothing-here stash pop', 'git --git-dir=/tmp/missing/.git stash drop']);

      assert.deepStrictEqual(reasonsOf(answers), [
        'Blocked: git stash pop applies the newest entry and drops it. The guard cannot read from here which stack it would change.',
        'Blocked: git stash drop deletes an entry for good. The guard cannot read from here which stack it would change.',
      ]);
    });
  });

  it.effect('names the written subcommand and prescribes apply, gives branch its own verb and names the first subcommand written', () => {
    return Effect.gen(function* () {
      const pop = yield* judge(RULE, TWO_ENTRIES, bashIn('git stash pop'));
      const branch = yield* judge(RULE, TWO_ENTRIES, bashIn('git stash branch rescue'));
      const first = yield* judge(RULE, TWO_ENTRIES, bashIn('git stash drop; git stash pop'));

      assert.include(pop, 'git stash apply stash@{0}');
      assert.strictEqual(reasonOf(branch), 'Blocked: git stash branch checks out a new branch from an entry and drops the entry. This main checkout shares its stack with every worktree of the repository, which holds 2 entries.');
      assert.include(reasonOf(first), 'git stash drop');
    });
  });

  it.effect('uses the singular for one entry and tells a main checkout that the stack is shared', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(
        RULE,
        {
          [WORK.repository]: withStash(1),
        },
        bashIn('git stash pop'),
      );

      assert.include(answer, 'This main checkout shares its stack with every worktree of the repository, which holds 1 entry.');
    });
  });

  it.effect('names the linked worktree it runs in', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(
        RULE,
        {
          [WORK.repository]: {
            ...withStash(2),
            'rev-parse --path-format=absolute --git-dir --git-common-dir': '/work/main/.git/worktrees/repository\n/work/main/.git',
          },
        },
        bashIn('git stash pop'),
      );

      assert.include(answer, 'This linked worktree (/work/repository) shares its stack with the main checkout and every other worktree, which holds 2 entries.');
    });
  });

  it.effect('passes outside a repository', () => {
    return Effect.gen(function* () {
      const answer = yield* judge(RULE, {}, bashIn('git stash pop'));

      assert.strictEqual(answer, 'allow');
    });
  });

  it.effect('still refuses a pop in a line it cannot read completely, and passes a read-only stash there', () => {
    return Effect.gen(function* () {
      const answers = yield* judgeAll(RULE, TWO_ENTRIES, ['git stash pop && echo "unterminated', 'git stash list && echo "unterminated']);

      assert.deepStrictEqual([answers[0] === 'allow', answers[1]], [false, 'allow']);
    });
  });

  it.effect('fails, for its closed fail mode to refuse, when git gives no answer, naming the read', () => {
    return Effect.gen(function* () {
      const failure = yield* failureWithoutGit(RULE, bashIn('git stash pop'));

      assert.isTrue(Predicate.isTagged(failure, 'GitReadFailed'));
      assert.include(failure.message, 'gave no answer: timed out');
    });
  });
});
