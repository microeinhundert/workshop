import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { ES_MODULES_CONSTRUCTOR } from '#src/features/workspace/lib/es-modules-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * A script that prints a resolved path the CommonJS way.
 */
const PRINTING_SCRIPT = 'node -p "require.resolve(\'x\')"\n';

layer(NodeServices.layer)('ES modules', (it) => {
  it.effect('reports a CommonJS module and each CommonJS construct outside the vendored skills and the changelogs', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/skills/vendored/scripts/tool.cjs': 'module.exports = {};\n',
        'package.json': {
          name: 'root',
        },
        'packages/kit/CHANGELOG.md': '- Ran `node -p 1` once.\n',
        'packages/kit/src/kit.ts': 'const kit = require("x");\n',
        'scripts/print.sh': PRINTING_SCRIPT,
        'skills-lock.json': {
          skills: {
            vendored: {
              source: 'someone/skills',
            },
          },
          version: 2,
        },
        'tooling/probe.cjs': 'export {};\n',
      });

      const check = yield* builtCheck(ES_MODULES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('es-modules'),
          fix: "Run `node --input-type=module -e 'console.log(…)'`: `node -p` has no module form.",
          message: 'Line 1 of scripts/print.sh holds `node -p`, which runs CommonJS.',
          subject: 'scripts/print.sh:1',
        },
        {
          entry: CheckIdSchema.make('es-modules'),
          fix: "Import it (`import … from '…'`, or `await import('…')`); resolve a path with `import.meta.resolve('…')`.",
          message: 'Line 1 of scripts/print.sh holds `require(…)`, which runs CommonJS.',
          subject: 'scripts/print.sh:1',
        },
        {
          entry: CheckIdSchema.make('es-modules'),
          fix: 'Write it as an ES module: `.mjs`, or `.ts` inside a workspace package.',
          message: 'tooling/probe.cjs is a CommonJS module.',
          subject: 'tooling/probe.cjs',
        },
      ]);
    });
  });
});
