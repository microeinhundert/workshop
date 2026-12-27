import { Array, Effect, FileSystem, Match, Order, Path, Schema, String } from 'effect';

import { artifactFileOf, artifactOf, describedFile } from '#src/features/steps/model/artifact-json.ts';
import { ArtifactFileSchema, type BuiltArtifact, type FileArtifact } from '#src/features/steps/model/artifact.ts';
import { ArtifactMismatch } from '#src/features/steps/model/step-failures.ts';
import { fileDigest } from '#src/shared/api/content-digest.ts';

/**
 * Reads an `artifact.json`.
 */
const decodeArtifactFile = Schema.decodeEffect(Schema.fromJsonString(ArtifactFileSchema));

/**
 * Writes an `artifact.json`.
 */
const encodeArtifactFile = Schema.encodeEffect(Schema.fromJsonString(ArtifactFileSchema));

/**
 * The name of an artifact's own file.
 */
const ARTIFACT_JSON = 'artifact.json';

/**
 * The fix of an artifact that cannot be used.
 */
const REBUILD_FIX = 'Rerun the whole workflow, so that its build stage builds the artifact again from the commit it releases.';

/**
 * The failure of an artifact file that cannot be read or written.
 */
const unreadable = (file: string) => {
  return (error: { readonly message: string }) => {
    return ArtifactMismatch.make({
      fix: REBUILD_FIX,
      message: `The artifact file ${file} cannot be used: ${error.message}.`,
    });
  };
};

/**
 * The content digest of an artifact's file, as `sha256:<hex>`.
 */
const digestOf = (file: string) => {
  return Effect.mapError(fileDigest(file), unreadable(file));
};

/**
 * The name every release file has in its artifact's folder, whatever it is attached under: a release file may itself be
 * called `artifact.json`.
 */
const RELEASE_FILE_CONTENT = 'content';

/**
 * The folder of a release file's artifact: its package's name, version and own name, which no two files share, and
 * which no tarball's folder has, whose name holds no `@`. The package's `/` is no folder of its own.
 */
const releaseFileFolder = ({ file, version, workspace }: FileArtifact) => {
  return `${String.replaceAll(workspace, '/', '+')}@${version}+${file.name}`;
};

/**
 * Where an artifact's file lies as the build made it, and the folder and name it is handed over in.
 */
interface ArtifactPlace {
  readonly file: string;
  readonly folder: string;
  readonly name: string;
}

/**
 * The place of a tarball: under its own name in a folder named after it without its extension.
 */
const tarballPlace = (path: Path.Path, file: string): ArtifactPlace => {
  const name = path.basename(file);

  return {
    file,
    folder: String.replace(name, /\.(?:tgz|tar\.gz)$/u, ''),
    name,
  };
};

/**
 * The place of an artifact's file: a tarball's ({@link tarballPlace}), or a release file's in a folder of its own
 * ({@link releaseFileFolder}).
 */
const placeOf = (path: Path.Path, artifact: BuiltArtifact) => {
  return Match.value(artifact).pipe(
    Match.withReturnType<ArtifactPlace>(),
    Match.discriminatorsExhaustive('kind')({
      files: (built) => {
        return {
          file: built.file.file,
          folder: releaseFileFolder(built),
          name: RELEASE_FILE_CONTENT,
        };
      },
      npm: ({ tarball }) => {
        return tarballPlace(path, tarball.file);
      },
      pages: ({ site }) => {
        return tarballPlace(path, site.file);
      },
    }),
  );
};

/**
 * Copies an artifact's file into its own folder under `out` ({@link placeOf}), returning the folder and the file's
 * name.
 */
const copyBuiltFile = Effect.fn('copyBuiltFile')(function* (out: string, artifact: BuiltArtifact) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { file, folder: own, name } = placeOf(path, artifact);
  const folder = path.join(out, own);

  yield* Effect.mapError(
    fileSystem.makeDirectory(folder, {
      recursive: true,
    }),
    unreadable(folder),
  );

  yield* Effect.mapError(fileSystem.copyFile(file, path.join(folder, name)), unreadable(file));

  return {
    folder,
    name,
  };
});

/**
 * Writes an artifact into its own folder under `out`: its file copied there, and beside it the `artifact.json` naming
 * the target, the version, the commit and the file's content digest, which the reusable workflow uploads as one
 * artifact. Returns the folder.
 */
export const writeArtifact = Effect.fn('writeArtifact')(function* (out: string, artifact: BuiltArtifact) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { folder, name } = yield* copyBuiltFile(out, artifact);
  const file = path.join(folder, ARTIFACT_JSON);
  const digest = yield* digestOf(path.join(folder, name));
  const text = yield* Effect.mapError(encodeArtifactFile(artifactFileOf(artifact, name, digest)), unreadable(file));

  yield* Effect.mapError(fileSystem.writeFileString(file, `${text}\n`), unreadable(file));

  return folder;
});

/**
 * The `artifact.json` of a folder.
 */
const readArtifactFile = Effect.fn('readArtifactFile')(
  function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const text = yield* fileSystem.readFileString(file);

    return yield* decodeArtifactFile(text);
  },
  (effect, file) => {
    return Effect.mapError(effect, unreadable(file));
  },
);

/**
 * The artifact a folder holds, its file checked against the digest its `artifact.json` names.
 */
const readArtifact = Effect.fn('readArtifact')(function* (folder: string) {
  const path = yield* Path.Path;
  const read = yield* readArtifactFile(path.join(folder, ARTIFACT_JSON));
  const file = path.join(folder, path.basename(describedFile(read)));
  const digest = yield* digestOf(file);

  if (digest !== read.digest) {
    return yield* ArtifactMismatch.make({
      fix: REBUILD_FIX,
      message: `The artifact of ${read.target.workspace} ${read.version} has the digest ${digest}, but its artifact.json names ${read.digest}: it changed after the build.`,
    });
  }

  return artifactOf(read, file);
});

/**
 * The artifacts the build stage wrote under a folder, as a later job downloads them there: one per subfolder holding an
 * `artifact.json`, each checked against its digest; none where the folder is not there (the run built nothing).
 */
export const readArtifacts = Effect.fn('readArtifacts')(function* (dir: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const there = yield* Effect.mapError(fileSystem.exists(dir), unreadable(dir));

  if (!there) {
    return [];
  }

  const entries = yield* Effect.mapError(fileSystem.readDirectory(dir), unreadable(dir));

  const folders = yield* Effect.filter(
    Array.sort(entries, Order.String),
    (entry) => {
      return Effect.mapError(fileSystem.exists(path.join(dir, entry, ARTIFACT_JSON)), unreadable(dir));
    },
    {
      concurrency: 1,
    },
  );

  return yield* Effect.forEach(
    folders,
    (entry) => {
      return readArtifact(path.join(dir, entry));
    },
    {
      concurrency: 1,
    },
  );
});
