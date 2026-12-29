import { hashSources, provideBuilt, runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Path } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { StorybookNotBuilt } from '#src/app/cli/build-failures.ts';
import { contributorFolders } from '#src/shared/api/contributors.ts';
import { BUILD_RECORD_FILE, encodeBuildRecord } from '#src/shared/model/build-record.ts';

/**
 * The folders of a workspace a Storybook is built from.
 */
const SOURCE_FOLDERS = ['.storybook', 'src'];

/**
 * The page Storybook writes beside the list of the parts for whoever works on that list, which no reader needs.
 */
const DEVELOPMENT_PAGE = 'manifests/components.html';

/**
 * Where a Storybook is built from and to: the repository's root, the folder that holds the `.storybook/` which shows
 * every contributor's stories, and the folder the pages go to, replaced if it exists.
 */
interface StorybookBuild {
  readonly host: string;
  readonly pages: string;
  readonly root: string;
}

/**
 * The folders the Storybook is built from, each by its path from the repository's
 * root: those of the one that shows the stories and of every contributor.
 */
const sourceFolders = Effect.fn('sourceFolders')(function* ({ host, root }: StorybookBuild) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const contributors = yield* contributorFolders(root, host);

  const folders = Array.cartesianWith([host, ...contributors], SOURCE_FOLDERS, (workspace, folder) => {
    return path.relative(root, path.join(workspace, folder));
  });

  return yield* Effect.filter(
    folders,
    (folder) => {
      return fileSystem.exists(path.join(root, folder));
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Runs Storybook's own build, which reports on this process's outputs, with its telemetry off: the configuration says
 * so too, but Storybook reports its start before it has read it.
 */
const runStorybook = Effect.fn('runStorybook')(function* ({ host, pages }: StorybookBuild) {
  const { exitCode } = yield* runProcess(
    ChildProcess.make('storybook', ['build', '--output-dir', pages], {
      cwd: host,
      env: {
        // Under another one, such as a test run's, React's JSX names every source file by its path on this machine.
        NODE_ENV: 'production',
        STORYBOOK_DISABLE_TELEMETRY: '1',
      },
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  ).pipe(
    Effect.catchTag('ProcessSignalled', ({ signal }) => {
      return StorybookNotBuilt.make({
        message: `storybook build was ended by ${signal}.`,
      });
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* StorybookNotBuilt.make({
      message: `storybook build ended with exit code ${exitCode}; its error is above.`,
    });
  }
});

/**
 * Builds the Storybook of every contributor as static pages, and writes beside them what
 * they were built from, read before the build: a file edited while it runs then counts as
 * changed. The record of an earlier build goes first, since Storybook empties the folder
 * of the pages as it starts, and a build that fails would leave none a record vouches for.
 */
export const buildStorybook = Effect.fn('buildStorybook')(function* (build: StorybookBuild) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const recordFile = path.join(path.dirname(build.pages), BUILD_RECORD_FILE);
  const folders = yield* sourceFolders(build);

  const hashes = yield* provideBuilt(Digest.layerWebCrypto)(
    hashSources(
      Array.map(folders, (source) => {
        return {
          root: build.root,
          source,
        };
      }),
    ),
  );

  yield* fileSystem.remove(recordFile, {
    force: true,
  });
  yield* runStorybook(build);
  yield* fileSystem.remove(path.join(build.pages, DEVELOPMENT_PAGE), {
    force: true,
  });

  const record = yield* encodeBuildRecord({
    folders,
    hashes,
  });

  yield* fileSystem.writeFileString(recordFile, record);
});
