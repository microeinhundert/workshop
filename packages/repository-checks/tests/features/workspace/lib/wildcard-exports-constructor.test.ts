import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { WILDCARD_EXPORTS_CONSTRUCTOR } from '#src/features/workspace/lib/wildcard-exports-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('Wildcard exports', (it) => {
  it.effect('reports every workspace whose exports map exports files by a wildcard, and passes a barrel', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/barrel/package.json': {
          exports: {
            '.': './src/app/barrel.ts',
          },
          name: '@demo/barrel',
        },
        'packages/files/package.json': {
          exports: {
            './*': './src/*',
          },
          name: '@demo/files',
        },
      });

      const check = yield* builtCheck(WILDCARD_EXPORTS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('wildcard-exports'),
          fix: 'Export one barrel at `.`, and a named entry beside it only for a reason its README states (bundle size, server and client, a module a tool loads by path); import from those entries.',
          message: 'The `exports` of packages/files/package.json export files by a wildcard: `./*`, `./src/*`.',
          subject: 'packages/files',
        },
      ]);
    });
  });
});
