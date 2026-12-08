import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, FileSystem, Path, Record, Ref, Schema, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { versionReleasePullRequest } from '#src/features/release-pull-request/lib/release-pull-request-version.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';
import { StageIdSchema } from '#src/shared/model/npm-records.ts';
import { type FakeWorld, makeWorld, type RegistryEntry } from '#tests/helpers/fake-world.ts';
import { configModuleText } from '#tests/helpers/release-config-files.ts';
import { JOB_ENV, WIDGETS_CONFIG } from '#tests/helpers/release-scenario.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The widgets Project in a `next` prerelease train: a `next` release lane beside `prod`.
 */
export const WIDGETS_TRAIN_CONFIG: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  lanes: {
    next: {
      approval: true,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  prerelease: 'next',
};

/**
 * The gadgets Project, sharing `.changeset/` with widgets: `@acme/gadgets`, tagged `gadgets@<version>`, into `prod`.
 */
export const GADGETS_CONFIG: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  name: 'gadgets',
  targets: [
    {
      kind: 'npm',
      tag: 'gadgets@{version}',
      workspace: '@acme/gadgets',
    },
  ],
};

/**
 * JSON as text, for a manifest.
 */
const encodeJsonText = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The manifest of a workspace of `acme/widgets` at a version.
 */
const manifest = (name: string, version: string) => {
  return {
    name,
    repository: {
      type: 'git',
      url: 'git+https://github.com/acme/widgets.git',
    },
    version,
  };
};

/**
 * The configuration files of the widgets and gadgets Projects in a repository.
 */
export interface TrainRepository {
  readonly gadgets: string;
  readonly root: string;
  readonly widgets: string;
}

/**
 * A repository of two Projects sharing `.changeset/`, each configured in its workspace: widgets (`@acme/widgets`
 * 1.2.0, with the given configuration) and gadgets (`@acme/gadgets` 2.0.0). A changed configuration is a new
 * repository, since Node caches a configuration module it imported.
 */
export const trainRepository = Effect.fn('trainRepository')(function* (widgetsConfig: Schema.Json = WIDGETS_TRAIN_CONFIG) {
  const path = yield* Path.Path;

  const files: FileTree = {
    'package.json': {
      name: 'acme',
      private: true,
      workspaces: ['packages/*'],
    },
    'packages/gadgets/package.json': manifest('@acme/gadgets', '2.0.0'),
    'packages/gadgets/release.config.ts': yield* configModuleText(GADGETS_CONFIG),
    'packages/widgets/package.json': manifest('@acme/widgets', '1.2.0'),
    'packages/widgets/release.config.ts': yield* configModuleText(widgetsConfig),
  };

  const root = yield* temporaryDirectory(files).pipe(Effect.orDie);

  const repository: TrainRepository = {
    gadgets: path.join(root, 'packages/gadgets/release.config.ts'),
    root,
    widgets: path.join(root, 'packages/widgets/release.config.ts'),
  };

  return repository;
});

/**
 * A version the registry published earlier, from an earlier commit.
 */
const publishedEarlier = (stageId: string): RegistryEntry => {
  return {
    distTag: 'latest',
    gitHead: 'beef000000000000000000000000000000000001',
    integrity: `sha512-${stageId}`,
    stageId: StageIdSchema.make(stageId),
    status: 'published',
  };
};

/**
 * The world of the train repository: its checkout's workspaces at their versions with the given changesets pending,
 * and the registry holding both packages' current stable versions, published.
 */
export const trainWorld = (changesets: readonly PendingChangeset[]) => {
  return makeWorld((empty) => {
    return Struct.assign(empty, {
      changesets,
      registry: {
        '@acme/gadgets': {
          '2.0.0': publishedEarlier('stage-gadgets'),
        },
        '@acme/widgets': {
          '1.2.0': publishedEarlier('stage-widgets'),
        },
      },
      workspaces: {
        '@acme/gadgets': {
          folder: 'packages/gadgets',
          version: '2.0.0',
        },
        '@acme/widgets': {
          folder: 'packages/widgets',
          version: '1.2.0',
        },
      },
    });
  });
};

/**
 * Versions the working tree for a Project's release pull request in a job of `acme/widgets` against the world.
 */
export const releasePullRequestIn = (world: FakeWorld, configFile: string) => {
  return versionReleasePullRequest(configFile).pipe(inWorld(world, 'release-pr'), Effect.provideService(ConfigProvider.ConfigProvider, JOB_ENV));
};

/**
 * Merges the release pull requests the world's checkout holds into the repository on disk: each workspace's manifest at
 * the version the world's Changesets gave it, as the merged commit holds them.
 */
export const merged = Effect.fn('merged')(function* (world: FakeWorld, root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { workspaces } = yield* Ref.get(world.state);

  yield* Effect.forEach(
    Record.toEntries(workspaces),
    Effect.fnUntraced(function* ([name, workspace]) {
      const text = yield* encodeJsonText(manifest(name, workspace.version));

      yield* fileSystem.writeFileString(path.join(root, workspace.folder, 'package.json'), text);
    }, Effect.orDie),
    {
      concurrency: 1,
    },
  );
});
