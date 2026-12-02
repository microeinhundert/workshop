import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect } from 'effect';

import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links-constructor.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the Policy with no options at a session start in the given folder, so it reads the workspaces the checkout's
 * root manifest declares, and returns the context it adds.
 */
const startIn = (cwd: string) => {
  return sessionStartContext(WORKSPACE_LINKS_CONSTRUCTOR, cwd, {});
};

layer(SESSION_STATE_LAYER)('WORKSPACE_LINKS_CONSTRUCTOR without a manifests glob', (it) => {
  it.effect("reads the workspaces of the root manifest's Yarn form, leaving out the folders a negated glob takes out", () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'modules/core/package.json': {
          name: '@acme/core',
        },
        'modules/sandbox/package.json': {
          name: '@acme/sandbox',
        },
        'package.json': {
          name: 'acme',
          workspaces: {
            packages: ['modules/*', '!modules/sandbox'],
          },
        },
      });

      const context = yield* startIn(root);

      assert.include(context, '`@acme/core` is not installed');
      assert.notInclude(context, '@acme/sandbox');
    });
  });

  it.effect('reads no workspace in a checkout whose root has no manifest', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'packages/ui/package.json': {
          name: '@acme/ui',
        },
      });

      const context = yield* startIn(root);

      assert.strictEqual(context, '');
    });
  });
});
