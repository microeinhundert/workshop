import { Effect, FileSystem, Path } from 'effect';

import type { DocumentedProject } from '#src/app/cli/assemble.ts';
import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import { decodeProjectMetadata, encodeProjectMetadata, PROJECT_METADATA_FILE } from '#src/shared/model/project-metadata.ts';
import { ReleaseBuildFailed } from '#src/shared/model/released-build-failures.ts';

/**
 * A project whose sub-site is built from a commit, with the release it then describes.
 */
export interface CommitBuild {
  readonly commit: string;
  readonly project: DocumentedProject;
  readonly release: CoveredRelease;
}

/**
 * A sub-site taken from a checkout.
 */
interface Taking {
  readonly build: CommitBuild;
  readonly checkout: string;
  /**
   * The root of the repository the checkout was made of, which the docs app's folder is relative to.
   */
  readonly root: string;
}

/**
 * Writes the metadata of a sub-site with the release it describes.
 */
export const writeRelease = Effect.fn('writeRelease')(function* (directory: string, release: CoveredRelease) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(directory, 'dist', PROJECT_METADATA_FILE);
  const text = yield* fileSystem.readFileString(file);
  const metadata = yield* decodeProjectMetadata(text);

  const written = yield* encodeProjectMetadata({
    ...metadata,
    release,
  });

  yield* fileSystem.writeFileString(file, `${written}\n`);
});

/**
 * A failure of the file system or of a file's contents while a docs app's sub-site is settled, as the deployment's own,
 * naming the docs app, so the command line prints it once.
 */
export const settlingFailed = (directory: string) => {
  return (cause: { readonly message: string }) => {
    return ReleaseBuildFailed.make({
      message: `The built docs of ${directory} could not be settled: ${cause.message}`,
    });
  };
};

/**
 * The folder a docs app's build wrote in a checkout, failing where it holds no pages or no metadata, before anything
 * built here is removed.
 */
const builtIn = Effect.fn('builtIn')(function* (checkout: string, relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const built = path.join(checkout, relative, 'dist');
  const pagesThere = yield* fileSystem.exists(path.join(built, 'pages'));
  const metadataThere = yield* fileSystem.exists(path.join(built, PROJECT_METADATA_FILE));

  if (!pagesThere || !metadataThere) {
    return yield* ReleaseBuildFailed.make({
      message: `The build in ${checkout} wrote no pages or no ${PROJECT_METADATA_FILE} to ${relative}/dist.`,
    });
  }

  return built;
});

/**
 * Takes the built sub-site of a docs app from a checkout in place of the one built here: its pages, and its metadata
 * with the release it describes, which the build of an older shell did not write. Nothing built here is removed before
 * the checkout is known to hold both.
 */
export const takeFromCheckout = Effect.fn('takeFromCheckout')(
  function* ({ build, checkout, root }: Taking) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const { directory, pages } = build.project;
    const built = yield* builtIn(checkout, path.relative(root, directory));

    yield* fileSystem.remove(pages, {
      force: true,
      recursive: true,
    });
    yield* fileSystem.copy(path.join(built, 'pages'), pages);
    yield* fileSystem.copyFile(path.join(built, PROJECT_METADATA_FILE), path.join(directory, 'dist', PROJECT_METADATA_FILE));
    yield* writeRelease(directory, build.release);
  },
  (effect, { build }) => {
    return Effect.catchTags(effect, {
      PlatformError: settlingFailed(build.project.directory),
      SchemaError: settlingFailed(build.project.directory),
    });
  },
);
