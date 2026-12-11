import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { fakeGh } from '#tests/helpers/fake-gh.ts';
import { CASE_TIMEOUT, edited, type RepositoryMessage, STOP, stoppedWith, unquotedMessages } from '#tests/helpers/repository-messages.ts';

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
 * The recipes whose message the case checks in a real repository: the stop and edit checks, which ask the repository
 * with git itself.
 */
const recipes = Effect.fn('recipes')(function* () {
  const emptyGithub = yield* fakeGh({
    issues: {},
    pullRequests: {},
  });

  const messages: readonly RepositoryMessage[] = [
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
      branch: 'feat/shop-142-cart',
      config: 'recipes/issue-keys.config.ts',
      files: {
        'node_modules/.bin/gh': emptyGithub,
        'src/cart.ts': 'const total = 1;\n',
      },
      pages: ['recipes/issue-keys.mdx'],
      project: RECIPE_PROJECT,
      steps: [edited('src/cart.ts'), stoppedWith('Fixed PR 12.')],
      text: "Bare reference: PR 12.\nFix: Restate each with its link, the reference alone as the link's text and not a title, such as [#32](https://github.com/<owner>/<repo>/pull/32), and end the turn again.",
    },
  ];

  return messages;
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the recipes say the agent reads in a repository', (it) => {
  it.effect(
    'is what the hook writes for the session, from the configuration the page shows',
    () => {
      return Effect.gen(function* () {
        const messages = yield* recipes();
        const problems = yield* unquotedMessages(messages);

        assert.deepStrictEqual(problems, []);
      });
    },
    CASE_TIMEOUT,
  );
});
