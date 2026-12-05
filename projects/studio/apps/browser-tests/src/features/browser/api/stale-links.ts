import { Array, Clock, Duration, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';

/**
 * The prefix of the temporary folders the synthesis makes to replace a link in one step.
 */
export const LINK_FOLDER_PREFIX = '.link-';

/**
 * How long a `.link-*` folder is left alone: the synthesis holds one only for the moment between making it and renaming
 * the link out of it, so one this old is a killed run's and no live run's.
 */
const LINK_FOLDER_GRACE = Duration.minutes(5);

/**
 * Removes the entry at `entry` when it is a symbolic link, and reports whether it did. Never follows the link, and never
 * removes anything else.
 */
const removeIfLink = Effect.fnUntraced(function* (entry: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* fileSystem.lstat(entry).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  const isLink = Option.exists(info, (found) => {
    return found.type === 'SymbolicLink';
  });

  if (isLink) {
    yield* fileSystem.remove(entry, {
      force: true,
    });
  }

  return isLink;
});

/**
 * Whether `scratch` is a real folder (no link) that nothing has touched for longer than the grace period. A folder a
 * concurrent sweep removed meanwhile is not.
 */
const isOld = Effect.fnUntraced(function* (scratch: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const now = yield* Clock.currentTimeMillis;
  const info = yield* fileSystem.lstat(scratch).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  const folder = Option.filter(info, (found) => {
    return found.type === 'Directory';
  });

  const modified = Option.flatMap(folder, (found) => {
    return found.mtime;
  });

  return Option.exists(modified, (time) => {
    return now - time.getTime() > Duration.toMillis(LINK_FOLDER_GRACE);
  });
});

/**
 * Whether none of the `entries` of the folder `scratch` is anything but a symbolic link. An entry a concurrent sweep
 * removed meanwhile is none.
 */
const holdsOnlyLinks = Effect.fnUntraced(function* (scratch: string, entries: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const foreign = yield* Effect.findFirst(entries, (entry) => {
    return fileSystem.lstat(path.join(scratch, entry)).pipe(
      Effect.map((found) => {
        return found.type !== 'SymbolicLink';
      }),
      Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeed(false))),
    );
  });

  return Option.isNone(foreign);
});

/**
 * Removes the `.link-*` folder `scratch` a killed run left: a real folder older than the grace period that holds
 * nothing but links. A younger folder may belong to a concurrent run, and one that holds anything else is not ours.
 */
const removeAbandonedLinkFolder = Effect.fnUntraced(function* (scratch: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const old = yield* isOld(scratch);
  const listed = old ? yield* fileSystem.readDirectory(scratch).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone))) : Option.none<readonly string[]>();
  const entries = Option.getOrElse(listed, Array.empty<string>);

  if (Option.isNone(listed) || !(yield* holdsOnlyLinks(scratch, entries))) {
    return;
  }

  yield* Effect.forEach(
    entries,
    (entry) => {
      return removeIfLink(path.join(scratch, entry));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* fileSystem.remove(scratch, {
    force: true,
  });
});

/**
 * Removes what earlier builds left in the synthesized `folder`: the links no name of `wanted` stands for any more (an
 * old `chromium-<revision>` after a Playwright upgrade), and the `.link-*` folders no run holds
 * ({@link removeAbandonedLinkFolder}). Removes nothing but links and those folders: a file or folder of any other name
 * stays, since the folder may hold what a person put there.
 */
export const removeStale = Effect.fnUntraced(function* (folder: string, wanted: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectory(folder);

  yield* Effect.forEach(
    entries,
    (entry) => {
      if (pipe(entry, String.startsWith(LINK_FOLDER_PREFIX))) {
        return removeAbandonedLinkFolder(path.join(folder, entry));
      }

      if (Array.contains(wanted, entry)) {
        return Effect.void;
      }

      return Effect.asVoid(removeIfLink(path.join(folder, entry)));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
