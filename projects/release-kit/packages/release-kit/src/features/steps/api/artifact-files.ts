import { Array, Effect, FileSystem, Order, Path, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';

import { type ArtifactFile, ArtifactFileSchema, type BuiltArtifact, NpmArtifactFileSchema } from '#src/features/steps/model/artifact.ts';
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
 * Whether an `artifact.json` describes an npm tarball rather than a site's.
 */
const isNpmArtifactFile = Schema.is(NpmArtifactFileSchema);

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
 * The file an artifact's build made: an npm tarball, or a site's tarball.
 */
const builtFile = (artifact: BuiltArtifact) => {
  if (artifact.kind !== 'npm') {
    return artifact.site.file;
  }

  return artifact.tarball.file;
};

/**
 * Copies an artifact's file into its own folder under `out`, named after the file without its extension, returning
 * the folder and the file's name.
 */
const copyBuiltFile = Effect.fn('copyBuiltFile')(function* (out: string, artifact: BuiltArtifact) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = builtFile(artifact);
  const name = path.basename(file);
  const folder = path.join(out, String.replace(name, /\.(?:tgz|tar\.gz)$/u, ''));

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
 * The `artifact.json` of an artifact whose file is the given name in its folder.
 */
const artifactFileOf = (artifact: BuiltArtifact, name: string, digest: string): ArtifactFile => {
  if (artifact.kind !== 'npm') {
    return {
      commit: artifact.commit,
      digest,
      site: {
        file: name,
      },
      target: {
        kind: artifact.kind,
        workspace: artifact.workspace,
      },
      version: artifact.version,
    };
  }

  return {
    commit: artifact.commit,
    digest,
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
};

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
 * The artifact an `artifact.json` names, its file in the given folder.
 */
const artifactOf = (read: ArtifactFile, file: string): BuiltArtifact => {
  if (isNpmArtifactFile(read)) {
    return {
      commit: read.commit,
      kind: read.target.kind,
      tarball: {
        ...read.tarball,
        file,
      },
      version: read.version,
      workspace: read.target.workspace,
    };
  }

  return {
    commit: read.commit,
    kind: 'pages',
    site: {
      file,
    },
    version: read.version,
    workspace: read.target.workspace,
  };
};

/**
 * The name of the file an `artifact.json` describes.
 */
const describedFile = (read: ArtifactFile) => {
  if (isNpmArtifactFile(read)) {
    return read.tarball.file;
  }

  return read.site.file;
};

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
