import { Effect, FileSystem, Function, Option, Path, Schema } from 'effect';

import type { SupportedPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { LOCKFILES, type ManagerFacts, requirePackageManager, tellsManager } from '#src/features/package-manager/model/package-manager.ts';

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
 * What a folder tells of its package manager: its `package.json`'s `packageManager` field (none when the file is
 * missing, no JSON or has none) and the lockfiles it holds.
 */
const folderFacts = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const field = yield* manifestField(path.join(folder, 'package.json')).pipe(Effect.orElseSucceed(Option.none<string>));

  const lockfiles = yield* Effect.filter(
    LOCKFILES,
    (lockfile) => {
      return fileSystem.exists(path.join(folder, lockfile)).pipe(Effect.orElseSucceed(Function.constFalse));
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
