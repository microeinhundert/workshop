import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path, type Schema } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';

/**
 * The repository the targets are released from.
 */
export const TARGET_REPOSITORY = 'acme/widgets';

/**
 * A repository of two workspaces whose npm package names the given repository field.
 */
export const monorepo = (repository: Schema.Json): FileTree => {
  return {
    'package.json': {
      name: 'root',
      private: true,
      workspaces: ['packages/*'],
    },
    'packages/docs/package.json': {
      name: '@acme/docs',
      private: true,
      scripts: {
        build: 'vite build',
      },
      version: '1.0.0',
    },
    'packages/widgets/package.json': {
      name: '@acme/widgets',
      repository,
      version: '1.2.0',
    },
    'packages/widgets/release.config.ts': '',
  };
};

/**
 * The workspaces of the given configuration's targets, in a repository
 * of the given files, its configuration in the widgets workspace.
 */
export const resolveIn = Effect.fn('resolveIn')(function* (files: FileTree, config: ReleaseConfigInput) {
  const path = yield* Path.Path;
  const root = yield* temporaryDirectory(files).pipe(Effect.orDie);
  const decoded = yield* decodedConfig(config);

  return yield* targetWorkspaces(path.join(root, 'packages/widgets/release.config.ts'), decoded, TARGET_REPOSITORY);
});
