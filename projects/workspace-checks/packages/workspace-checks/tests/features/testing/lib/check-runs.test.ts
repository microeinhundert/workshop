import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect } from 'effect';

import { CheckIdSchema } from '#src/features/check/model/check.ts';
import { runCheck, runConfig } from '#src/features/testing/lib/check-runs.ts';
import { temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';

/**
 * A Check written in code that requires a license file at the root.
 */
const LICENSE_CHECK = {
  id: CheckIdSchema.make('license'),
  run: (context: { readonly trackedPaths: readonly string[] }) => {
    if (Array.contains(context.trackedPaths, 'LICENSE')) {
      return Effect.succeed([]);
    }

    return Effect.succeed([
      {
        fix: 'Add a LICENSE file at the root.',
        message: 'The repository has no LICENSE.',
        subject: 'LICENSE',
      },
    ]);
  },
};

/**
 * A TypeScript configuration that places a Check written in code, importing Effect as a consumer's configuration does.
 */
const CODE_CONFIG = unindent`
  import { Effect } from '${import.meta.resolve('effect')}';

  export default {
    checks: [
      {
        id: 'readme',
        run: (context) => Effect.succeed(context.trackedPaths.includes('README.md') ? [] : [{ fix: 'Add a README.md.', message: 'The repository has no README.md.', subject: 'README.md' }]),
      },
    ],
  };
`;

layer(NodeServices.layer)('Check runs', (it) => {
  it.effect('runs one Check over a temporary repository and compares it with an empty baseline', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: [],
        },
      });

      const run = yield* runCheck(LICENSE_CHECK, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('license'),
          fix: 'Add a LICENSE file at the root.',
          message: 'The repository has no LICENSE.',
          subject: 'LICENSE',
        },
      ]);
    });
  });

  it.effect("runs the repository's own configuration, a Check written in code included", () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: [],
        },
        'workspace-checks.config.ts': CODE_CONFIG,
      });

      const run = yield* runConfig(root);

      assert.deepStrictEqual(run.ran, [CheckIdSchema.make('readme')]);

      assert.deepStrictEqual(
        Array.map(run.newViolations, (violation) => {
          return violation.subject;
        }),
        ['README.md'],
      );
    });
  });
});
