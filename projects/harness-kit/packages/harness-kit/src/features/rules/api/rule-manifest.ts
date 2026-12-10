import { Array, Effect, FileSystem, Option, Order, Path, pipe, type PlatformError, Schema, String } from 'effect';

import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * What a manifest holds: the paths below the target of the rule files its owner wrote.
 */
const ManifestSchema = Schema.Struct({
  files: Schema.Array(Schema.String),
});

/**
 * A manifest as JSON text.
 */
const manifestJson = Schema.fromJsonString(ManifestSchema);

/**
 * Reads a manifest's text.
 */
const decodeManifest = Schema.decodeUnknownEffect(manifestJson);

/**
 * Writes a manifest's text.
 */
const encodeManifest = Schema.encodeEffect(manifestJson);

/**
 * The start of a manifest's file name: hidden and not Markdown, so Claude Code does not read it as a rule.
 */
const MANIFEST_PREFIX = '.harness-rules.';

/**
 * The end of a manifest's file name.
 */
const MANIFEST_SUFFIX = '.json';

/**
 * The file name of the manifest of an owner, the id of the Policy.
 */
export const manifestName = (owner: string): string => {
  return pipe(MANIFEST_PREFIX, String.concat(encodeURIComponent(owner)), String.concat(MANIFEST_SUFFIX));
};

/**
 * The paths a manifest lists; none when it is missing or unreadable, which counts as no manifest.
 */
export const readManifest = Effect.fnUntraced(function* (manifest: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* absentWhenUnreadable(fileSystem.readFileString(manifest));

  return yield* Effect.transposeOption(Option.map(text, decodeManifest)).pipe(
    Effect.map((found) => {
      return Option.map(found, ({ files }) => {
        return files;
      });
    }),
    Effect.orElseSucceed(() => {
      return Option.none<readonly string[]>();
    }),
  );
});

/**
 * Records the paths below the target in the manifest, sorted.
 */
export const writeManifest = Effect.fnUntraced(function* (manifest: string, destinations: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* Effect.orDie(
    encodeManifest({
      files: Array.sort(destinations, Order.String),
    }),
  );

  yield* fileSystem.writeFileString(manifest, text);
});

/**
 * Whether a file name is a manifest of some owner.
 */
const isManifestName = (name: string): boolean => {
  return pipe(name, String.startsWith(MANIFEST_PREFIX)) && pipe(name, String.endsWith(MANIFEST_SUFFIX));
};

/**
 * Whether the target holds the manifest of an owner other than the one named: someone has migrated to manifests
 * already.
 */
export const hasOtherManifest = Effect.fnUntraced(function* (target: string, own: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* absentWhenUnreadable(fileSystem.readDirectory(target));

  return Option.exists(names, (found) => {
    return Array.some(found, (name) => {
      return name !== own && isManifestName(name);
    });
  });
});

/**
 * Removes a folder that holds nothing, and the empty folders above it below the target.
 */
const pruneEmpty = Effect.fnUntraced(function* (target: string, folder: string): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (folder === target || !liesWithin(path, folder, target)) {
    return;
  }

  const names = yield* absentWhenUnreadable(fileSystem.readDirectory(folder));

  if (Option.exists(names, Array.isReadonlyArrayNonEmpty)) {
    return;
  }

  yield* fileSystem.remove(folder, {
    force: true,
  });
  yield* pruneEmpty(target, path.dirname(folder));
});

/**
 * Removes the target when it holds nothing.
 */
export const removeIfEmpty = Effect.fnUntraced(function* (target: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* absentWhenUnreadable(fileSystem.readDirectory(target));

  if (Option.exists(names, Array.isReadonlyArrayEmpty)) {
    yield* fileSystem.remove(target, {
      force: true,
    });
  }
});

/**
 * Removes the files an earlier run listed and this one no longer writes, and the folders they leave empty. A listed
 * path that leaves the target is ignored.
 */
export const removeStale = Effect.fnUntraced(function* (target: string, previous: readonly string[], kept: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const stale = Array.filter(previous, (destination) => {
    return !Array.contains(kept, destination) && liesWithin(path, path.join(target, destination), target);
  });

  yield* Effect.forEach(
    stale,
    (destination) => {
      const file = path.join(target, destination);

      return Effect.andThen(
        fileSystem.remove(file, {
          force: true,
        }),
        pruneEmpty(target, path.dirname(file)),
      );
    },
    {
      concurrency: 1,
    },
  );
});
