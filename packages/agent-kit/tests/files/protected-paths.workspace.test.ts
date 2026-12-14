import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { repositoryAt, workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect, Predicate } from 'effect';

import protectedPathsFile from '#data/protected-paths.json' with { type: 'json' };
import { decodeProtectedPaths } from '#src/features/owner-approval/model/protected-paths.ts';
import { loadedFiles } from '#tests/helpers/loaded-files.ts';

/**
 * The module `node src/app/cli.ts owner-approval` starts, relative to the repository: Node evaluates it and every
 * module it imports, transitively, before the command decides, so each of them can change the decision.
 */
const ENTRY = 'packages/agent-kit/src/app/cli.ts';

layer(NodeServices.layer)('The protected paths', (it) => {
  it.effect('cover every file of the repository the owner-approval command loads before it decides, so weakening the check needs the owner', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);
      const repository = yield* repositoryAt(root);
      const protectedPaths = yield* decodeProtectedPaths(protectedPathsFile);
      const decisive = yield* loadedFiles(repository, ENTRY);
      const unprotected = Array.filter(decisive, Predicate.not(matchesAnyGlob(protectedPaths.paths)));

      assert.include(decisive, 'packages/agent-kit/src/features/owner-approval/lib/owner-approval-reasons.ts');
      assert.include(decisive, 'packages/effect-kit/src/shared/lib/glob-match.ts');
      assert.deepStrictEqual(unprotected, []);
    });
  });
});
