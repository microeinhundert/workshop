import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, Record, Tuple } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import type { BuiltArtifact, FileArtifact } from '#src/features/steps/model/artifact.ts';
import { FILES_CONFIG } from '#tests/helpers/observed-files.ts';
import { configModuleText } from '#tests/helpers/release-config-files.ts';

/**
 * The changelog of `@acme/widgets`, whose entries are the bodies of its GitHub Releases.
 */
const FILES_CHANGELOG = '# @acme/widgets\n\n## 1.4.0\n\n### Minor Changes\n\n- 2b3c4d5: Widgets roll.\n\n## 1.3.0\n\n### Minor Changes\n\n- 1a2b3c4: Widgets fold flat.\n';

/**
 * What the manifest of `@acme/widgets` says of its publication: the repository it is published from where a
 * configuration releases it to npm, else that it is private.
 */
const publication = ({ targets }: ReleaseConfigInput) => {
  const isOnNpm = Array.some(targets, ({ kind, workspace }) => {
    return kind === 'npm' && workspace === '@acme/widgets';
  });

  if (!isOnNpm) {
    return {
      private: true,
    };
  }

  return {
    repository: {
      type: 'git',
      url: 'git+https://github.com/acme/widgets.git',
    },
  };
};

/**
 * A repository of workspaces under `packages/`, with `@acme/widgets` (manifest at the given
 * version, with the scripts its release files and its site are built with, a changelog and its `schema.json`;
 * private unless the configuration releases it to npm), the package `@acme/gadgets` at 2.0.0 and
 * the given release configuration at its root: the path of the configuration file.
 */
export const filesRepository = Effect.fn('filesRepository')(function* (version: string, config: ReleaseConfigInput = FILES_CONFIG) {
  const path = yield* Path.Path;

  const files: FileTree = {
    'package.json': {
      name: 'acme',
      private: true,
      workspaces: ['packages/*'],
    },
    'packages/gadgets/package.json': {
      name: '@acme/gadgets',
      repository: 'git+https://github.com/acme/widgets.git',
      version: '2.0.0',
    },
    'packages/widgets/CHANGELOG.md': FILES_CHANGELOG,
    'packages/widgets/package.json': {
      ...publication(config),
      name: '@acme/widgets',
      scripts: {
        build: 'vite build',
        compile: 'widgets-compiler',
        manual: 'widgets-manual',
      },
      version,
    },
    'packages/widgets/schema.json': '{"widgets":true}',
    'release.config.ts': yield* configModuleText(config),
  };

  const root = yield* temporaryDirectory(files).pipe(Effect.orDie);

  return path.join(root, 'release.config.ts');
});

/**
 * Whether an artifact is a release file.
 */
const isFileArtifact = (artifact: BuiltArtifact): artifact is FileArtifact => {
  return artifact.kind === 'files';
};

/**
 * The release files the build job handed over in a folder, each one's text by the name it is attached under.
 */
export const handedOverFiles = Effect.fn('handedOverFiles')(function* (out: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const artifacts = yield* readArtifacts(out);

  const texts = yield* Effect.forEach(
    Array.filter(artifacts, isFileArtifact),
    Effect.fnUntraced(function* ({ file }) {
      const text = yield* fileSystem.readFileString(file.file);

      return Tuple.make(file.name, text);
    }),
    {
      concurrency: 1,
    },
  );

  return Record.fromEntries(texts);
});
