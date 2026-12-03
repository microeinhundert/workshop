import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { bash, CASE_TIMEOUT, edited, ranBash, type RepositoryMessage, STOP, subagentBash, unquotedMessages } from '#tests/helpers/repository-messages.ts';

/**
 * The folder a page of Built-in Policies names as the project.
 */
const POLICY_PROJECT = '/work/repository';

/**
 * A turbo that reports one type error, as the stop command of the Stop checks page runs it.
 */
const FAILING_TURBO = unindent`
  #!/bin/sh
  echo "src/a.ts(1,1): error TS2322: Type 'string' is not assignable to type 'number'."
  exit 1
`;

/**
 * The messages the pages of Built-in Policies quote from the git guards and the stop checks, which ask a real
 * repository with git itself.
 */
const POLICY_MESSAGES: readonly RepositoryMessage[] = [
  {
    branch: 'main',
    config: 'policies/git.config.ts',
    files: {},
    pages: ['policies/git-and-forge.mdx', 'concepts/how-a-hook-call-is-decided.mdx'],
    project: POLICY_PROJECT,
    steps: [bash('git commit -m "Add docs"')],
    text: 'Blocked: this commit would land on main, a shared branch.\nFix: Move the work onto a branch of its own first: git switch -c <task type>/<issue key>-<slug>, then commit.',
  },
  {
    branch: 'feat/x',
    config: 'policies/git.config.ts',
    files: {},
    pages: ['policies/git-and-forge.mdx'],
    project: POLICY_PROJECT,
    steps: [bash('git commit -m "Add docs"')],
    text: 'Blocked: the branch name feat/x does not follow <task type>/<issue key>-<slug>: its slug x does not open with a lowercased issue key, such as abc-123.\nFix: Rename the branch while it has no commits of its own: git branch -m <task type>/<issue key>-<slug>, then commit as a separate command.',
  },
  {
    branch: 'main',
    config: 'policies/git.config.ts',
    files: {},
    pages: ['policies/git-and-forge.mdx'],
    project: POLICY_PROJECT,
    steps: [bash('git push origin main')],
    text: 'Blocked: this push writes to main, a shared branch.\nFix: Move the work onto a branch of its own: git switch -c <task type>/<issue key>-<slug> --no-track origin/main, then push that branch. If you genuinely need to move a shared branch, run the push yourself, outside the agent.',
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/git.config.ts',
    files: {},
    pages: ['policies/git-and-forge.mdx'],
    project: POLICY_PROJECT,
    steps: [bash('git stash pop')],
    text: 'Blocked: git stash pop applies the newest entry and drops it. This main checkout shares its stack with every worktree of the repository, which holds no entries.\nFix: Look first: git stash list; use an entry without dropping it: git stash apply stash@{0}. If it must go, run git stash pop yourself, outside the agent.',
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/git.config.ts',
    files: {},
    pages: ['policies/git-and-forge.mdx'],
    project: POLICY_PROJECT,
    steps: [subagentBash('git switch main', 'worker')],
    text: 'Blocked: git switch from the worker agent switches the branch of the checkout the session shares.\nFix: Work in a worktree of your own instead: use EnterWorktree, or have the agent spawned with isolation: "worktree".',
  },
  {
    branch: 'release/1.0',
    config: 'policies/git.config.ts',
    files: {},
    pages: ['policies/git-and-forge.mdx'],
    project: POLICY_PROJECT,
    steps: [bash('git merge --squash feat/abc-1-docs')],
    text: 'Blocked: this would put a squashed commit on release/1.0.\nFix: Merge with a merge commit instead: git merge --no-ff feat/abc-1-docs.',
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/git.config.ts',
    files: {},
    pages: ['policies/git-and-forge.mdx'],
    project: POLICY_PROJECT,
    steps: [subagentBash('git commit -m "Add docs"', 'Explore')],
    text: 'Blocked: git commit from the Explore agent, which only reads.\nFix: Do not route around this: report the block in your own output and hand the write back to whoever spawned you.',
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/git.config.ts',
    files: {},
    pages: ['policies/git-and-forge.mdx'],
    project: POLICY_PROJECT,
    steps: [bash('gh pr merge 12 --merge')],
    text: 'Blocked by the forge guard: this command would merge a pull request, which only a person does here.\nFix: Leave the merge or approval to a person: say in your answer that the pull request is ready for them.',
  },
  {
    branch: 'feat/abc-1-docs',
    commits: ['Add docs', 'Add docs'],
    config: 'policies/git.config.ts',
    files: {},
    pages: ['policies/git-and-forge.mdx'],
    project: POLICY_PROJECT,
    steps: [ranBash('git commit -m "Add docs"')],
    text: 'The commit subject “Add docs” needs another wording: it repeats the subject of an earlier commit on this branch.\nFix: Say what this commit does: git commit --amend -m "<issue key> - <what this commit does>".',
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/stop-checks.config.ts',
    files: {
      'apps/web/src/a.ts': 'export const a: number = "a";\n',
      'node_modules/.bin/turbo': FAILING_TURBO,
      'package.json': '{ "name": "repository", "private": true }\n',
    },
    pages: ['policies/stop-checks-and-hand-off.mdx', 'concepts/sessions-and-stop-checks.mdx'],
    project: POLICY_PROJECT,
    steps: [edited('apps/web/src/a.ts'), STOP],
    text: unindent`
      \`npx turbo run lint --filter=...[37d0beebec6a60cf0cf78736eae0c50d88b3a2d6]\` failed (exit 1). Fix these issues:

      src/a.ts(1,1): error TS2322: Type 'string' is not assignable to type 'number'.

      The full output is in /work/repository/.git/harness-kit/session-1/stop-output/lint.log.
      Fix: Fix these issues, then end the turn again; \`npx turbo run lint --filter=...[37d0beebec6a60cf0cf78736eae0c50d88b3a2d6]\` in /work/repository checks them.
    `,
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/stop-checks.config.ts',
    files: {
      'docs/setup.md': '# Setup\n',
      'README.md': '# Repository\n',
    },
    pages: ['policies/stop-checks-and-hand-off.mdx'],
    project: POLICY_PROJECT,
    steps: [edited('README.md'), edited('docs/setup.md'), STOP],
    text: unindent`
      \`feat/abc-1-docs\` in /work/repository holds work that is only on this machine: 2 changed file(s) not committed.
      Fix: Commit the 2 changed file(s) in /work/repository: the subject says what the commit does; leave out files that are not this session's work.
      Push: git push -u origin HEAD
      Commit and push without asking; if the work rightly stays local, say why in your hand-off.
    `,
  },
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the pages of Built-in Policies say the git guards and stop checks write', (it) => {
  it.effect(
    'is what the hook writes for the session, from the configuration the page shows',
    () => {
      return Effect.gen(function* () {
        const problems = yield* unquotedMessages(POLICY_MESSAGES);

        assert.deepStrictEqual(problems, []);
      });
    },
    CASE_TIMEOUT,
  );
});
