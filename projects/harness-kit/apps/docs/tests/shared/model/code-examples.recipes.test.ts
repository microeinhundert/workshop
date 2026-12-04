import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { bash, CASE_TIMEOUT, edited, type RepositoryMessage, STOP, unquotedMessages } from '#tests/helpers/repository-messages.ts';

/**
 * The folder a recipe page names as the project, which stands for the temporary repository the case works in.
 */
const RECIPE_PROJECT = '/work/repository';

/**
 * A lint script that finds one problem, as ESLint reports it.
 */
const FAILING_LINT = unindent`
  console.log("src/cart.ts\\n  1:7  error  'total' is assigned a value but never used  no-unused-vars\\n\\n✖ 1 problem (1 error, 0 warnings)");
  process.exit(1);
`;

/**
 * The recipes whose message the case checks in a real repository: the stop and edit checks, and the git guards, which
 * ask the repository with git itself.
 */
const RECIPES: readonly RepositoryMessage[] = [
  {
    branch: 'feat/shop-142-cart',
    config: 'recipes/lint-before-stop.config.ts',
    files: {
      'lint.mjs': FAILING_LINT,
      'node_modules/.bin/eslint': '',
      'package.json': '{ "name": "shop", "private": true, "scripts": { "lint": "node lint.mjs" } }\n',
      'src/cart.ts': 'const total = 1;\n',
    },
    pages: ['recipes/lint-before-stop.mdx'],
    project: RECIPE_PROJECT,
    steps: [edited('src/cart.ts'), STOP],
    text: unindent`
      \`npm run --silent lint\` failed (exit 1). Fix these issues:

      src/cart.ts
        1:7  error  'total' is assigned a value but never used  no-unused-vars

      ✖ 1 problem (1 error, 0 warnings)

      The full output is in /work/repository/.git/harness-kit/session-1/stop-output/lint.log.
      Fix: Fix these issues, then end the turn again; \`npm run --silent lint\` in /work/repository checks them.
    `,
  },
  {
    branch: 'feat/shop-142-cart',
    config: 'recipes/format.config.ts',
    files: {
      'src/cart.ts': 'const total=1\n',
    },
    pages: ['recipes/format-edited-files.mdx'],
    project: RECIPE_PROJECT,
    steps: [edited('src/cart.ts')],
    text: 'format-on-edit: node_modules/.bin/prettier is missing, so the edited file was not formatted; run `npm ci`; a fresh worktree has no node_modules.',
  },
  {
    branch: 'main',
    config: 'recipes/plugin.config.ts',
    files: {},
    pages: ['recipes/ship-in-a-plugin.mdx'],
    project: RECIPE_PROJECT,
    steps: [bash('git push origin main')],
    text: 'Blocked: this push writes to main, a shared branch.\nFix: Push to your own branch, then open a pull request with gh pr create --fill.\nSee https://wiki.acme.dev/engineering/git.',
  },
  {
    branch: 'feature/checkout',
    config: 'recipes/issue-keys.config.ts',
    files: {},
    pages: ['recipes/issue-keys.mdx'],
    project: RECIPE_PROJECT,
    steps: [bash('git commit -m "Add the checkout"')],
    text: 'Blocked: the branch name feature/checkout does not follow <task type>/<issue key>-<slug>: its prefix feature is not a task type (feat, fix, chore).\nFix: Rename the branch while it has no commits of its own: git branch -m <task type>/<issue key>-<slug>, then commit as a separate command.',
  },
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the recipes say the agent reads in a repository', (it) => {
  it.effect(
    'is what the hook writes for the session, from the configuration the page shows',
    () => {
      return Effect.gen(function* () {
        const problems = yield* unquotedMessages(RECIPES);

        assert.deepStrictEqual(problems, []);
      });
    },
    CASE_TIMEOUT,
  );
});
