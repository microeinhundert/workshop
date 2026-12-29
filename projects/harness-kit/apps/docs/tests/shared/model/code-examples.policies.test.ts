import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { bash, CASE_TIMEOUT, edited, ranBash, type RepositoryMessage, STOP, unquotedMessages } from '#tests/helpers/repository-messages.ts';

/**
 * The folder a page of Built-in Policies names as the project.
 */
const POLICY_PROJECT = '/work/repository';

/**
 * A turbo that reports one failed test, as the stop command of the Stop checks page runs it.
 */
const FAILING_TURBO = unindent`
  #!/bin/sh
  echo 'FAIL src/cart.test.ts > total > adds the prices'
  echo 'AssertionError: expected 3 to equal 5'
  exit 1
`;

/**
 * An ESLint that reports one problem in the file it is given, as the Linting page's configuration runs it.
 */
const FAILING_ESLINT = unindent`
  #!/bin/sh
  echo "$PWD/$2"
  echo "  1:7  error  'a' is assigned a value but never used  no-unused-vars"
  exit 1
`;

/**
 * An ESLint that finds no configuration and says so in the first
 * lines the real one prints (10.15.0), which exits with 2 then.
 */
const UNCONFIGURED_ESLINT = unindent`
  #!/bin/sh
  printf '%s\\n' '' 'Oops! Something went wrong! :(' '' 'ESLint: 10.15.0' '' "ESLint couldn't find an eslint.config.* file." >&2
  exit 2
`;

/**
 * A type check that reports one error, as the Linting page's configuration runs it.
 */
const FAILING_TSC = unindent`
  #!/bin/sh
  echo "src/a.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'."
  exit 1
`;

/**
 * The Bash command whose edit the Formatting page quotes `shell-edits` on.
 */
const SED_EDIT = 'sed -i "" s/1/2/ src/a.ts';

/**
 * The Bash command whose writer the Formatting page quotes `shell-edits` guessing at.
 */
const FORMAT_AND_CHECK = 'npx vp fmt src && node check.mjs';

/**
 * The messages the pages of Built-in Policies quote from the Policies that
 * ask a real repository with git itself: the stop checks and `shell-edits`.
 */
const POLICY_MESSAGES: readonly RepositoryMessage[] = [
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
      \`npx turbo run test --filter=...[37d0beebec6a60cf0cf78736eae0c50d88b3a2d6]\` failed (exit 1). Fix these issues:

      FAIL src/cart.test.ts > total > adds the prices
      AssertionError: expected 3 to equal 5

      The full output is in /work/repository/.git/harness-kit/session-1/stop-output/tests.log.
      Fix: Fix these issues, then end the turn again; \`npx turbo run test --filter=...[37d0beebec6a60cf0cf78736eae0c50d88b3a2d6]\` in /work/repository checks them.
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
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/linting.config.ts',
    files: {
      'node_modules/.bin/eslint': FAILING_ESLINT,
      'node_modules/.bin/tsc': FAILING_TSC,
      'src/a.ts': 'const a: number = "a";\n',
    },
    pages: ['policies/linting.mdx'],
    project: POLICY_PROJECT,
    steps: [edited('src/a.ts'), STOP],
    text: unindent`
      \`node_modules/.bin/eslint --no-warn-ignored src/a.ts\` failed (exit 1). Fix these issues:

      /work/repository/src/a.ts
        1:7  error  'a' is assigned a value but never used  no-unused-vars

      \`node_modules/.bin/tsc --noEmit --pretty false\` failed (exit 1). Fix these issues:

      src/a.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.

      The full output is in /work/repository/.git/harness-kit/session-1/stop-output/lint.log.
      Fix: Fix these issues in /work/repository, then end the turn again, which lints the changed files again.
    `,
    tracked: {
      '.gitignore': 'node_modules/\n',
      'tsconfig.json': '{}\n',
    },
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/linting.config.ts',
    files: {
      'package-lock.json': '{}\n',
      'src/a.ts': 'const a: number = "a";\n',
    },
    pages: ['policies/linting.mdx'],
    project: POLICY_PROJECT,
    steps: [edited('src/a.ts'), STOP],
    text: 'node_modules/.bin/eslint is missing, so the changed files it takes were not linted; run `npm ci`; a fresh worktree has no node_modules.',
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/linting.config.ts',
    files: {
      'node_modules/.bin/eslint': UNCONFIGURED_ESLINT,
      'src/a.ts': 'const a: number = "a";\n',
    },
    pages: ['policies/linting.mdx'],
    project: POLICY_PROJECT,
    steps: [edited('src/a.ts'), STOP],
    text: unindent`
      \`node_modules/.bin/eslint --no-warn-ignored src/a.ts\` could not run (exit 2), so the changed files it takes were not linted.

      Oops! Something went wrong! :(

      ESLint: 10.15.0

      ESLint couldn't find an eslint.config.* file.

      The full output is in /work/repository/.git/harness-kit/session-1/stop-output/lint.log.
      Fix: Make every linter run in /work/repository, then end the turn again, which lints the changed files again.
    `,
    tracked: {
      '.gitignore': 'node_modules/\n',
    },
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/shell-edits.config.ts',
    files: {},
    pages: ['policies/formatting.mdx'],
    project: POLICY_PROJECT,
    steps: [
      bash(SED_EDIT),
      {
        ...ranBash(SED_EDIT),
        writes: {
          'src/a.ts': 'export const a = 2;\n',
        },
      },
    ],
    text: "This Bash call changed a tracked file through `sed`: `src/a.ts`. Change a file's text with the Edit and Write tools instead, so the edit can be reviewed and the hooks that follow an edit see it; `git diff` shows what this call changed.",
    tracked: {
      'src/a.ts': 'export const a = 1;\n',
    },
  },
  {
    branch: 'feat/abc-1-docs',
    config: 'policies/shell-edits.config.ts',
    files: {},
    pages: ['policies/formatting.mdx'],
    project: POLICY_PROJECT,
    steps: [
      bash(FORMAT_AND_CHECK),
      {
        ...ranBash(FORMAT_AND_CHECK),
        writes: {
          'src/a.ts': 'export const a = 2;\n',
        },
      },
    ],
    text: "A tracked file changed during this Bash call, and `node` may have changed it: `src/a.ts`. If it did, change a file's text with the Edit and Write tools instead, so the edit can be reviewed and the hooks that follow an edit see it; `git diff` shows what this call changed.",
    tracked: {
      'src/a.ts': 'export const a = 1;\n',
    },
  },
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the pages of Built-in Policies say the stop checks and shell-edits write', (it) => {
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
