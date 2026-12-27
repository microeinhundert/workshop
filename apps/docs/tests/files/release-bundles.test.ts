import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { type Workspace, workspaceRoot, workspacesAt } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Path, Record, Result } from 'effect';

import release from '#release.config.ts';
import { SITE_PART_FILE } from '#src/shared/model/site-part.ts';

/**
 * The names of the workspaces the parts are built from: each part, and each workspace that takes part in one with a
 * development dependency on it, which a release does not follow by itself.
 */
const feedingNames = (workspaces: readonly Workspace[], parts: readonly string[]) => {
  return Array.filterMap(workspaces, ({ manifest, name }) => {
    const feeds = Array.some(parts, (part) => {
      return name === part || Record.has(manifest.devDependencies ?? {}, part);
    });

    if (feeds) {
      return Result.succeed(name);
    }

    return Result.failVoid;
  });
};

layer(NodeServices.layer)("The site's release", (it) => {
  it.effect('covers every shared app that is a part of the site and every workspace that takes part in one', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* workspaceRoot(import.meta.dirname);
      const workspaces = yield* workspacesAt(root);

      const parts = yield* Effect.filter(
        workspaces,
        ({ folder }) => {
          return fileSystem.exists(path.join(root, folder, SITE_PART_FILE));
        },
        {
          concurrency: 8,
        },
      );

      const partNames = Array.map(parts, ({ name }) => {
        return name;
      });

      const bundled = Array.flatMap(release.targets, ({ bundles }) => {
        return bundles;
      });

      assert.isNotEmpty(partNames);
      assert.sameMembers(bundled, feedingNames(workspaces, partNames));
    });
  });
});
