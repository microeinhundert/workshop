import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { KIT_LAUNCHERS_CONSTRUCTOR } from '#src/features/workspace/lib/kit-launchers-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * The launcher as kit-foundation holds it.
 */
const LAUNCHER = 'export const launchKit = (kit) => kit;\n';

/**
 * A kit's stand-in, which runs the launcher beside it.
 */
const STAND_IN = "import { launchKit } from '#bin/kit-launcher.mjs';\n\nawait launchKit({ name: 'probe' });\n";

layer(NodeServices.layer)('Kit launchers', (it) => {
  it.effect('passes where every kit holds the launcher as kit-foundation does', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
        },
        'packages/kit-foundation/src/app/kit-launcher.mjs': LAUNCHER,
        'projects/probe/packages/probe/bin/kit-launcher.mjs': LAUNCHER,
        'projects/probe/packages/probe/bin/probe.mjs': STAND_IN,
      });

      const check = yield* builtCheck(KIT_LAUNCHERS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, []);
    });
  });

  it.effect('reports a copy that differs from kit-foundation’s and a stand-in with no copy beside it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
        },
        'packages/kit-foundation/src/app/kit-launcher.mjs': LAUNCHER,
        'projects/demo/packages/demo/bin/demo.mjs': STAND_IN,
        'projects/probe/packages/probe/bin/kit-launcher.mjs': 'export const launchKit = () => {};\n',
        'projects/probe/packages/probe/bin/probe.mjs': STAND_IN,
      });

      const check = yield* builtCheck(KIT_LAUNCHERS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('kit-launchers'),
          fix: 'Copy it there: `cp packages/kit-foundation/src/app/kit-launcher.mjs projects/demo/packages/demo/bin/kit-launcher.mjs`.',
          message: 'projects/demo/packages/demo/bin/demo.mjs runs #bin/kit-launcher.mjs, but projects/demo/packages/demo/bin/kit-launcher.mjs, the copy of packages/kit-foundation/src/app/kit-launcher.mjs, is missing.',
          subject: 'projects/demo/packages/demo/bin/kit-launcher.mjs',
        },
        {
          entry: CheckIdSchema.make('kit-launchers'),
          fix: 'Change packages/kit-foundation/src/app/kit-launcher.mjs, never a copy, and copy it over: `cp packages/kit-foundation/src/app/kit-launcher.mjs projects/probe/packages/probe/bin/kit-launcher.mjs`.',
          message: 'projects/probe/packages/probe/bin/kit-launcher.mjs differs from packages/kit-foundation/src/app/kit-launcher.mjs, which it copies.',
          subject: 'projects/probe/packages/probe/bin/kit-launcher.mjs',
        },
      ]);
    });
  });
});
