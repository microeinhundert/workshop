import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { EXPORT_TARGETS_CONSTRUCTOR } from '#src/features/workspace/lib/export-targets-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('Export targets', (it) => {
  it.effect('reports every workspace whose exports map points at a source file outside an entry, and passes a barrel', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/barrel/package.json': {
          exports: {
            '.': './src/app/barrel.ts',
            './testing': './tests/helpers/testing.ts',
          },
          name: '@demo/barrel',
        },
        'packages/modules/package.json': {
          exports: {
            '.': './src/app/modules.ts',
            './model': './src/shared/model/model.ts',
          },
          name: '@demo/modules',
        },
      });

      const check = yield* builtCheck(EXPORT_TARGETS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('export-targets'),
          fix: 'Point the entry at a barrel in `src/app/` that re-exports what it offers; `tests/helpers/testing.ts`, a root `*.config.ts` and a module in `tooling/` are the other targets.',
          message: 'The `exports` of packages/modules/package.json point at source files outside an entry: `./src/shared/model/model.ts`.',
          subject: 'packages/modules',
        },
      ]);
    });
  });
});
