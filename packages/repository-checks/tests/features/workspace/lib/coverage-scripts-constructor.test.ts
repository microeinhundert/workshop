import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { COVERAGE_SCRIPTS_CONSTRUCTOR } from '#src/features/workspace/lib/coverage-scripts-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('Coverage scripts', (it) => {
  it.effect('reports every workspace whose `test:coverage` script ends in a flag, and passes the open form', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/closed/package.json': {
          name: '@demo/closed',
          scripts: {
            'test:coverage': 'vp test --coverage',
          },
        },
        'packages/open/package.json': {
          name: '@demo/open',
          scripts: {
            'test:coverage': 'HOUSE_COVERAGE=true vp test',
          },
        },
      });

      const check = yield* builtCheck(COVERAGE_SCRIPTS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('coverage-scripts'),
          fix: 'Set the script to `HOUSE_COVERAGE=true vp test`, with any other environment assignments before `vp test`, and build its `vite.config.ts` with `packageConfig` (or `HOUSE_COVERAGE`) of `@microeinhundert/oxlint-config/package-config`.',
          message: 'The `test:coverage` script of packages/closed/package.json is `vp test --coverage`, which takes the arguments after `npm run test:coverage --` as its own instead of passing them to `vp test`.',
          subject: 'packages/closed',
        },
      ]);
    });
  });
});
