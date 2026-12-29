import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { WORKSPACE_READMES_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-readmes-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('Workspace READMEs', (it) => {
  it.effect('reports every workspace without a README.md, and passes one that has it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/described/package.json': {
          name: '@demo/described',
        },
        'packages/described/README.md': '# described\n',
        'packages/silent/package.json': {
          name: '@demo/silent',
        },
      });

      const check = yield* builtCheck(WORKSPACE_READMES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('workspace-readmes'),
          fix: 'Add a README.md that says what the workspace is and how to work on it, as docs/conventions/documentation.md#the-parts-of-a-readme lays out.',
          message: 'The workspace packages/silent has no README.md.',
          subject: 'packages/silent',
        },
      ]);
    });
  });
});
