import { Array, Effect, FileSystem, Order, Path, Schema } from 'effect';
import { Digest } from 'effect/crypto';

import { type Artifact, type ArtifactFile, ArtifactFileSchema } from '#src/features/steps/model/artifact.ts';
import { ArtifactMismatch } from '#src/features/steps/model/step-failures.ts';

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
 * The content digest of a file, as `sha256:<hex>`.
 */
const digestOf = Effect.fn('digestOf')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const digest = yield* Digest.Digest;
  const bytes = yield* Effect.mapError(fileSystem.readFile(file), unreadable(file));
  const hex = yield* digest.digestHex(Digest.sha256, bytes);

  return `sha256:${hex}`;
});

/**
 * Copies an artifact's tarball into its own folder under `out`, returning the folder and the tarball's file name.
 */
const copyTarball = Effect.fn('copyTarball')(function* (out: string, artifact: Artifact) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const name = path.basename(artifact.tarball.file);
  const folder = path.join(out, path.basename(name, '.tgz'));

  yield* Effect.mapError(
    fileSystem.makeDirectory(folder, {
      recursive: true,
    }),
    unreadable(folder),
  );

  yield* Effect.mapError(fileSystem.copyFile(artifact.tarball.file, path.join(folder, name)), unreadable(artifact.tarball.file));

  return {
    folder,
    name,
  };
});

/**
 * Writes an artifact into its own folder under `out`: its tarball copied there, and beside it the `artifact.json`
 * naming the target, the version, the commit and the tarball's content digest, which the reusable workflow uploads as
 * one artifact. Returns the folder.
 */
export const writeArtifact = Effect.fn('writeArtifact')(function* (out: string, artifact: Artifact) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { folder, name } = yield* copyTarball(out, artifact);
  const file = path.join(folder, ARTIFACT_JSON);

  const written: ArtifactFile = {
    commit: artifact.commit,
    digest: yield* digestOf(path.join(folder, name)),
    tarball: {
      ...artifact.tarball,
      file: name,
    },
    target: {
      kind: artifact.kind,
      workspace: artifact.workspace,
    },
    version: artifact.version,
  };

  const text = yield* Effect.mapError(encodeArtifactFile(written), unreadable(file));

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
 * The artifact a folder holds, its tarball checked against the digest its `artifact.json` names.
 */
const readArtifact = Effect.fn('readArtifact')(function* (folder: string) {
  const path = yield* Path.Path;
  const read = yield* readArtifactFile(path.join(folder, ARTIFACT_JSON));
  const tarball = path.join(folder, path.basename(read.tarball.file));
  const digest = yield* digestOf(tarball);

  if (digest !== read.digest) {
    return yield* ArtifactMismatch.make({
      fix: REBUILD_FIX,
      message: `The artifact of ${read.target.workspace} ${read.version} has the digest ${digest}, but its artifact.json names ${read.digest}: it changed after the build.`,
    });
  }

  const artifact: Artifact = {
    commit: read.commit,
    kind: read.target.kind,
    tarball: {
      ...read.tarball,
      file: tarball,
    },
    version: read.version,
    workspace: read.target.workspace,
  };

  return artifact;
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

  const folders = yield* Effect.filter(Array.sort(entries, Order.String), (entry) => {
    return Effect.mapError(fileSystem.exists(path.join(dir, entry, ARTIFACT_JSON)), unreadable(dir));
  });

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
