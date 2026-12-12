import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { RELEASE_TARGETS_CONSTRUCTOR } from '#src/features/workspace/lib/release-targets-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * The release configuration of the `kit` project, with one npm target that ships `@demo/kit-shipped`.
 */
const RELEASE_CONFIG = unindent`
  export default defineConfig({
    name: 'kit',
    targets: [
      {
        kind: 'npm',
        workspace: '@demo/kit-shipped',
      },
    ],
  });
`;

layer(NodeServices.layer)('Release targets', (it) => {
  it.effect('reports a project package that is not private and that no release target of its project ships, and passes a private or a shipped one', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*', 'projects/*/packages/*'],
        },
        'packages/shared/package.json': {
          name: '@demo/shared',
        },
        'projects/kit/packages/private/package.json': {
          name: '@demo/kit-private',
          private: true,
        },
        'projects/kit/packages/shipped/package.json': {
          name: '@demo/kit-shipped',
        },
        'projects/kit/packages/shipped/release.config.ts': RELEASE_CONFIG,
        'projects/kit/packages/unshipped/package.json': {
          name: '@demo/kit-unshipped',
        },
        'projects/other/packages/borrowed/package.json': {
          name: '@demo/kit-shipped-elsewhere',
        },
      });

      const check = yield* builtCheck(RELEASE_TARGETS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('release-targets'),
          fix: 'Mark the package `"private": true` in its package.json, or ship it: name it as the `workspace` of a target in a release.config.ts of its project.',
          message: 'The package @demo/kit-unshipped of projects/kit/packages/unshipped is not private, so the boundary checks count it as published, but no target of a release.config.ts of the project kit ships it.',
          subject: 'projects/kit/packages/unshipped',
        },
        {
          entry: CheckIdSchema.make('release-targets'),
          fix: 'Mark the package `"private": true` in its package.json, or ship it: name it as the `workspace` of a target in a release.config.ts of its project.',
          message: 'The package @demo/kit-shipped-elsewhere of projects/other/packages/borrowed is not private, so the boundary checks count it as published, but no target of a release.config.ts of the project other ships it.',
          subject: 'projects/other/packages/borrowed',
        },
      ]);
    });
  });
});
