import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { GLOB_COPIES_CONSTRUCTOR } from '#src/features/workspace/lib/glob-copies-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * An install action whose restore step caches the `packages/*` workspaces but not the `apps/*` ones.
 */
const INSTALL_ACTION = unindent`
  runs:
    using: composite
    steps:
      - uses: actions/cache/restore@abc
        with:
          path: |
            node_modules
            apps/*/node_modules
            packages/*/node_modules
`;

layer(NodeServices.layer)('Glob copies', (it) => {
  it.effect("reports each difference between the root manifest's workspace globs and their copies, and passes matching copies", () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.github/actions/install/action.yml': INSTALL_ACTION,
        'package.json': {
          name: 'root',
          scripts: {
            'fmt:root': "vp fmt . '!apps/**'",
            'fmt:root:check': "vp fmt --check . '!apps/**' '!packages/**'",
          },
          workspaces: ['apps/*', 'packages/*'],
        },
      });

      const check = yield* builtCheck(GLOB_COPIES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('glob-copies'),
          fix: "Make every copy list exactly the root package.json's `workspaces` globs: a `<glob>/node_modules` cache path in each cache step of .github/actions/install/action.yml, and a `'!<folder>/**'` negation in each of the root scripts fmt:root and fmt:root:check.",
          message: 'The root script fmt:root lacks the negation !packages/**, which the workspace glob packages/* names.',
          subject: 'the root script fmt:root lacks the negation !packages/**, which the workspace glob packages/* names',
        },
      ]);
    });
  });
});
