import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, pipe, String } from 'effect';

import { GIT_SAFETY } from '#src/features/permissions/model/permission-presets.ts';

/**
 * Whether a `Bash(…)` rule matches a command as Claude Code's permission rules read it: `*` stands for any text,
 * spaces included, and a pattern that ends in ` *` also matches the command without the space and what follows.
 */
const bashRuleMatches = (rule: string, command: string) => {
  const pattern = pipe(rule, String.slice('Bash('.length, -1));
  const bare = String.endsWith(pattern, ' *') ? [String.slice(pattern, 0, -2)] : [];

  return Array.some([pattern, ...bare], (candidate) => {
    const parts = pipe(
      String.split(candidate, '*'),
      Array.map((part) => {
        return RegExp.escape(part);
      }),
    );

    return new RegExp(`^${Array.join(parts, '.*')}$`, 'su').test(command);
  });
};

/**
 * The first rule of the preset that matches a command.
 */
const matchingRule = (command: string) => {
  return Array.findFirst(GIT_SAFETY, (rule) => {
    return bashRuleMatches(rule, command);
  });
};

describe('GIT_SAFETY', () => {
  it('denies each command that discards work, rewrites a pushed branch, skips the hooks or merges, by the rule that matches it', () => {
    const denied = Array.map(
      [
        'git reset --hard HEAD~1',
        'git checkout -- src/',
        'git checkout HEAD -- src/',
        'git checkout main~2 -- package.json',
        'git checkout .',
        'git checkout -f',
        'git checkout -f main',
        'git checkout --force main',
        'git checkout main --force',
        'git switch --discard-changes main',
        'git switch main --discard-changes',
        'git switch -f main',
        'git switch --force main',
        'git restore src/',
        'git clean -fd',
        'git stash drop',
        'git stash clear',
        'git stash pop',
        'git stash pop stash@{1}',
        'git push --force origin main',
        'git push origin main --force-with-lease',
        'git push -f',
        'git push origin +main',
        'git push origin +HEAD:main',
        'git push --mirror',
        'git push origin --mirror',
        'git push --no-verify',
        'git commit --no-verify -m wip',
        'git commit -m wip --no-verify',
        'gh pr merge 12',
        'gh api -X PUT repos/o/r/pulls/12/merge',
        "gh api --method PUT 'repos/o/r/pulls/12/merge' -f merge_method=squash",
        'gh api -X PUT repos/o/r/pulls/12/ccr/auto_merge -f merge_method=squash',
        'gh api graphql -f query=\'mutation { mergePullRequest(input: {pullRequestId: "PR_1"}) { clientMutationId } }\'',
        'gh api graphql -f query=\'mutation { enablePullRequestAutoMerge(input: {pullRequestId: "PR_1"}) { clientMutationId } }\'',
      ],
      (command) => {
        return `${command}: ${Option.getOrElse(matchingRule(command), Function.constant('none'))}`;
      },
    );

    assert.deepStrictEqual(denied, [
      'git reset --hard HEAD~1: Bash(git reset --hard*)',
      'git checkout -- src/: Bash(git checkout -- *)',
      'git checkout HEAD -- src/: Bash(git checkout * -- *)',
      'git checkout main~2 -- package.json: Bash(git checkout * -- *)',
      'git checkout .: Bash(git checkout .)',
      'git checkout -f: Bash(git checkout -f*)',
      'git checkout -f main: Bash(git checkout -f*)',
      'git checkout --force main: Bash(git checkout --force*)',
      'git checkout main --force: Bash(git checkout * --force*)',
      'git switch --discard-changes main: Bash(git switch --discard-changes*)',
      'git switch main --discard-changes: Bash(git switch * --discard-changes*)',
      'git switch -f main: Bash(git switch -f*)',
      'git switch --force main: Bash(git switch --force*)',
      'git restore src/: Bash(git restore *)',
      'git clean -fd: Bash(git clean *)',
      'git stash drop: Bash(git stash drop*)',
      'git stash clear: Bash(git stash clear*)',
      'git stash pop: Bash(git stash pop*)',
      'git stash pop stash@{1}: Bash(git stash pop*)',
      'git push --force origin main: Bash(git push --force*)',
      'git push origin main --force-with-lease: Bash(git push * --force*)',
      'git push -f: Bash(git push -f*)',
      'git push origin +main: Bash(git push * +*)',
      'git push origin +HEAD:main: Bash(git push * +*)',
      'git push --mirror: Bash(git push --mirror*)',
      'git push origin --mirror: Bash(git push * --mirror*)',
      'git push --no-verify: Bash(git push --no-verify*)',
      'git commit --no-verify -m wip: Bash(git commit --no-verify*)',
      'git commit -m wip --no-verify: Bash(git commit * --no-verify*)',
      'gh pr merge 12: Bash(gh pr merge*)',
      'gh api -X PUT repos/o/r/pulls/12/merge: Bash(gh api *pulls/*/merge*)',
      "gh api --method PUT 'repos/o/r/pulls/12/merge' -f merge_method=squash: Bash(gh api *pulls/*/merge*)",
      'gh api -X PUT repos/o/r/pulls/12/ccr/auto_merge -f merge_method=squash: Bash(gh api *pulls/*/auto_merge*)',
      'gh api graphql -f query=\'mutation { mergePullRequest(input: {pullRequestId: "PR_1"}) { clientMutationId } }\': Bash(gh api graphql *mergePullRequest*)',
      'gh api graphql -f query=\'mutation { enablePullRequestAutoMerge(input: {pullRequestId: "PR_1"}) { clientMutationId } }\': Bash(gh api graphql *enablePullRequestAutoMerge*)',
    ]);
  });

  it('lets the everyday forms of the same commands through', () => {
    const allowed = Array.filter(
      [
        'git push origin main',
        'git push -u origin claude/a-b',
        'git checkout main',
        'git checkout -b fix-flaky',
        'git switch -c feature',
        'git switch main',
        'git commit -m "a + b"',
        'git stash',
        'git stash apply 4f1c2a9',
        'git status',
        'gh api repos/o/r/pulls/12 --jq .merged',
        "gh api repos/o/r/pulls/12 --jq '{merged: .merged, mergeable: .mergeable, merge_commit_sha, auto_merge}'",
        "gh api 'repos/o/r/pulls?state=closed' --jq '.[] | select(.merged_at) | .number'",
        'gh api repos/o/r/pulls/12/comments',
        'gh api graphql -f query=\'{ repository(owner: "o", name: "r") { pullRequest(number: 12) { merged mergeable } } }\'',
      ],
      (command) => {
        return Option.isSome(matchingRule(command));
      },
    );

    assert.deepStrictEqual(allowed, []);
  });
});
