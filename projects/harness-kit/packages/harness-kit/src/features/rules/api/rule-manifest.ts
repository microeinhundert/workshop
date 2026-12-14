import { Array, Effect, FileSystem, Option, Order, Path, pipe, type PlatformError, Schema, String } from 'effect';

import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { writeFileAtomic } from '#src/shared/lib/atomic-write.ts';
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
 * What a manifest's file holds: none when it is missing; else the paths it lists, none inside when its text is no
 * manifest (a file cut short by a kit that wrote it in place, or written by hand). A manifest that is there but cannot
 * be read is never taken for a missing one, since only a target without any manifest is cleared of what no manifest
 * lists.
 */
export const readManifest = Effect.fnUntraced(function* (manifest: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* absentWhenUnreadable(fileSystem.readFileString(manifest));

  if (Option.isNone(text)) {
    return Option.none<Option.Option<readonly string[]>>();
  }

  const listed = yield* Effect.option(decodeManifest(text.value));

  return Option.some(
    Option.map(listed, ({ files }) => {
      return files;
    }),
  );
});

/**
 * Records the paths below the target in the manifest, sorted, atomically (`writeFileAtomic`), so a reader sees the old
 * manifest or the new one, never a part of either; the temporary file is made beside the target, never in it, where a
 * sync of another owner would meet it.
 */
export const writeManifest = Effect.fnUntraced(function* (manifest: string, destinations: readonly string[]) {
  const path = yield* Path.Path;

  const text = yield* Effect.orDie(
    encodeManifest({
      files: Array.sort(destinations, Order.String),
    }),
  );

  yield* writeFileAtomic(manifest, text, {
    directory: path.dirname(path.dirname(manifest)),
  });
});

/**
 * Whether a file name is a manifest of some owner.
 */
const isManifestName = (name: string): boolean => {
  return pipe(name, String.startsWith(MANIFEST_PREFIX)) && pipe(name, String.endsWith(MANIFEST_SUFFIX));
};

/**
 * The paths every manifest in the target lists, of every owner; none when one of them cannot be read, so what it lists
 * is unknown.
 */
const listedByAnyOwner = Effect.fnUntraced(function* (target: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* absentWhenUnreadable(fileSystem.readDirectory(target));

  const manifestNames = pipe(names, Option.getOrElse(Array.empty<string>), Array.filter(isManifestName));

  const manifests = yield* Effect.forEach(
    manifestNames,
    (name) => {
      return readManifest(path.join(target, name));
    },
    {
      concurrency: 1,
    },
  );

  return pipe(manifests, Array.getSomes, Option.all, Option.map(Array.flatten));
});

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

/**
 * Removes an entry of a target that is a file or a link, and the folders that leaves empty; a folder, and an entry that
 * is gone, stay as they are.
 */
const removeFile = Effect.fnUntraced(function* (target: string, entry: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(target, entry);
  const info = yield* absentWhenUnreadable(fileSystem.lstat(file));

  const isFolder = Option.exists(info, (found) => {
    return found.type === 'Directory';
  });

  if (Option.isNone(info) || isFolder) {
    return;
  }

  yield* fileSystem.remove(file, {
    force: true,
  });
  yield* pruneEmpty(target, path.dirname(file));
});

/**
 * Removes from a target written before manifests existed what no manifest lists, and the folders that leaves empty. The
 * entries are listed first and the manifests read after, and every owner records its manifest before it copies a file
 * (`refillTarget`), so a new file another owner's sync copies meanwhile is either not among the entries or listed by
 * then, and stays. Where a manifest cannot be read, nothing is removed. The one file this does not keep is a file of
 * the old target that another owner's first sync, running at the same moment, writes anew under its old name before
 * its manifest is read here: it is removed once, and that owner's next sync writes it again.
 */
export const removeUnlisted = Effect.fnUntraced(function* (target: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const entries = yield* absentWhenUnreadable(
    fileSystem.readDirectory(target, {
      recursive: true,
    }),
  );

  const listed = yield* listedByAnyOwner(target);

  if (Option.isNone(listed)) {
    return;
  }

  const unlisted = Array.filter(Option.getOrElse(entries, Array.empty<string>), (entry) => {
    return !isManifestName(entry) && !Array.contains(listed.value, entry);
  });

  yield* Effect.forEach(
    unlisted,
    (entry) => {
      return removeFile(target, entry);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
