import { causeProblem } from '@microeinhundert/kit-foundation';
import { Effect, FileSystem, Function, Option, Path, type PlatformError, Schema } from 'effect';

import type { SupportedPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { LOCKFILES, type ManagerFacts, requirePackageManager, tellsManager } from '#src/features/package-manager/model/package-manager.ts';
import { existsWhenReadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * The one field of a `package.json` the detection reads.
 */
const ManifestSchema = Schema.Struct({
  packageManager: Schema.optionalKey(Schema.String),
});

/**
 * Decodes a `package.json` from its text.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(ManifestSchema));

/**
 * The `packageManager` field of a `package.json`, none where it has none; fails where the file is missing or no JSON.
 */
const manifestField = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);
  const manifest = yield* decodeManifest(text);

  return Option.fromUndefinedOr(manifest.packageManager);
});

/**
 * Logs a `package.json` that could not be read or decoded (not one that is missing) as a warning, with the failure.
 */
const logManifestUnreadable = (file: string, error: PlatformError.PlatformError | Schema.SchemaError) => {
  return Effect.logWarning('package_manifest_unreadable').pipe(
    Effect.annotateLogs({
      file,
      problem: causeProblem(error),
    }),
  );
};

/**
 * What a folder tells of its package manager: its `package.json`'s `packageManager` field (none when the file is
 * missing, no JSON or has none) and the lockfiles it holds.
 */
const folderFacts = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const manifest = path.join(folder, 'package.json');

  const field = yield* manifestField(manifest).pipe(
    Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)),
    Effect.tapError((error) => {
      return logManifestUnreadable(manifest, error);
    }),
    Effect.orElseSucceed(Option.none<string>),
  );

  const lockfiles = yield* Effect.filter(
    LOCKFILES,
    (lockfile) => {
      return existsWhenReadable(fileSystem.exists(path.join(folder, lockfile)));
    },
    {
      concurrency: 'unbounded',
    },
  );

  const facts: ManagerFacts = {
    field,
    folder,
    lockfiles,
  };

  return facts;
});

/**
 * The facts of the nearest folder, from `folder` up to the file-system root, that tells of its package manager: a
 * workspace's lockfile lies in its root, above the package a Policy may work in.
 */
const nearestFacts = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<Option.Option<ManagerFacts>, never, FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path;
  const facts = yield* folderFacts(folder);
  const parent = path.dirname(folder);

  if (tellsManager(facts)) {
    return Option.some(facts);
  }

  if (parent === folder) {
    return Option.none();
  }

  return yield* nearestFacts(parent);
});

/**
 * Detects the package manager of the project the folder lies in (`requirePackageManager`): the configuration's
 * `override`, else the nearest folder that tells, else npm.
 */
export const detectPackageManager = Effect.fn('detectPackageManager')(function* (folder: string, override: Option.Option<SupportedPackageManager>) {
  const facts = Option.isSome(override) ? Option.none<ManagerFacts>() : yield* nearestFacts(folder);

  return yield* Effect.fromResult(requirePackageManager(facts, override));
});
