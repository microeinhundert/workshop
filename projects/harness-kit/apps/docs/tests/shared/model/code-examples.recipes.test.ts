import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { CASE_TIMEOUT, edited, type RepositoryMessage, STOP, unquotedMessages } from '#tests/helpers/repository-messages.ts';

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
 * What clang-tidy 23.1.7 printed for a source with a finding of its own and one in the header it includes, run with
 * the preset's command where the compile database was found.
 */
const CLANG_TIDY_FINDINGS = unindent`
  include/cart.h:7:35: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
      7 | inline Item *emptyCart() { return 0; }
        |                                   ^
        |                                   nullptr
  src/cart.cpp:4:22: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
      4 |   const Item *last = 0;
        |                      ^
        |                      nullptr
`;

/**
 * A clang-tidy that prints those findings and fails.
 */
const FAILING_CLANG_TIDY = `#!/bin/sh\ncat <<'FINDINGS'\n${CLANG_TIDY_FINDINGS}\nFINDINGS\nexit 1\n`;

/**
 * The recipes whose message the case checks in a real repository: the stop and edit checks.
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
    branch: 'feat/shop-142-cart',
    config: 'recipes/lint-cpp.config.ts',
    files: {
      '.clang-tidy': "Checks: '-*,modernize-use-nullptr'\n",
      'node_modules/.bin/clang-tidy': FAILING_CLANG_TIDY,
      'src/cart.cpp': '#include "cart.h"\n',
    },
    pages: ['recipes/lint-cpp.mdx'],
    project: RECIPE_PROJECT,
    steps: [edited('src/cart.cpp'), STOP],
    text: unindent`
      \`clang-tidy --quiet '--use-color=false' '--warnings-as-errors=*' src/cart.cpp\` failed (exit 1). Fix these issues:

      ${CLANG_TIDY_FINDINGS}

      The full output is in /work/repository/.git/harness-kit/session-1/stop-output/lint.log.
      Fix: Fix these issues in /work/repository, then end the turn again, which lints the changed files again.
    `,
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
