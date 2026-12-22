import { absentWhenUnreadable, folderEntries } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, String, Struct } from 'effect';

import { hasOtherManifest, manifestName, readManifest, removeIfEmpty, removeStale, removeUnlisted, writeManifest } from '#src/features/rules/api/rule-manifest.ts';
import { unlessDryRun } from '#src/shared/lib/dry-run.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * A rule file to write: where it is copied from and its path below the target.
 */
export interface RuleFile {
  readonly destination: string;
  readonly source: string;
}

/**
 * The real path of a folder, or the folder as given when it is missing.
 */
const realOrGiven = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.realPath(folder).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(path.resolve(folder));
    }),
  );
});

/**
 * The real paths of the home folder and of the Claude Code configuration folder (`CLAUDE_CONFIG_DIR`, else
 * `~/.claude`), each when known.
 */
const HOME_AND_CONFIG = Effect.gen(function* () {
  const path = yield* Path.Path;
  const homeValue = yield* sessionVariable('HOME');
  const configured = yield* sessionVariable('CLAUDE_CONFIG_DIR');

  const configFolder = Option.orElse(configured, () => {
    return Option.map(homeValue, (found) => {
      return path.join(found, '.claude');
    });
  });

  return {
    config: yield* Effect.transposeOption(Option.map(configFolder, realOrGiven)),
    home: yield* Effect.transposeOption(Option.map(homeValue, realOrGiven)),
  };
});

/**
 * Whether a path is an existing folder.
 */
const isFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenUnreadable(fileSystem.stat(folder));

  return Option.exists(info, (found) => {
    return found.type === 'Directory';
  });
});

/**
 * Why no rules are written into the session's folder, if they are not: it is no folder, it is the home folder, or it
 * is the Claude Code configuration folder (`CLAUDE_CONFIG_DIR`, else `~/.claude`) or lies inside it, compared as real
 * paths so a link to one of them counts as well.
 */
export const skipReason = Effect.fn('skipReason')(function* (folder: string) {
  const path = yield* Path.Path;

  if (!(yield* isFolder(folder))) {
    return Option.some(`${shownName(folder)} is not a directory`);
  }

  const real = yield* realOrGiven(folder);
  const { config, home } = yield* HOME_AND_CONFIG;

  if (Option.contains(home, real)) {
    return Option.some(`${shownName(folder)} is the home folder`);
  }

  if (
    Option.exists(config, (found) => {
      return liesWithin(path, real, found);
    })
  ) {
    return Option.some(`${shownName(folder)} is the Claude Code configuration folder or lies inside it`);
  }

  return Option.none<string>();
});

/**
 * Whether an entry of a folder of rules is a rule file: a regular file, or a symbolic link to one, since a person may
 * link a rule they keep elsewhere into the folder. A link that names nothing fails with the platform's error, naming
 * it.
 */
const isRuleFile = Effect.fnUntraced(function* (folder: string, { name, type }: FileSystem.DirectoryEntry) {
  if (type !== 'SymbolicLink') {
    return type === 'File';
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const linked = yield* fileSystem.stat(path.join(folder, name));

  return linked.type === 'File';
});

/**
 * The rule files directly in a folder, every `*.md` file by name ({@link isRuleFile}); none when the folder does not
 * exist.
 */
export const ruleFilesIn = Effect.fn('ruleFilesIn')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const exists = yield* fileSystem.exists(folder);

  if (!exists) {
    return Option.none<readonly string[]>();
  }

  const entries = yield* folderEntries(folder, String.endsWith('.md'));

  const files = yield* Effect.filter(
    entries,
    (entry) => {
      return isRuleFile(folder, entry);
    },
    {
      concurrency: 1,
    },
  );

  const names = pipe(files, Array.map(Struct.get('name')), Array.sort(Order.String));

  return Option.some<readonly string[]>(names);
});

/**
 * A rule file that is new or whose text differs from the one in the target: its path below the target and its new text.
 */
interface ChangedRule {
  readonly destination: string;
  readonly text: string;
}

/**
 * The rule file as a changed rule when the target does not hold its text yet; none when it does.
 */
const changedRule = Effect.fnUntraced(function* (target: string, file: RuleFile) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(file.source);
  const before = yield* absentWhenUnreadable(fileSystem.readFileString(path.join(target, file.destination)));

  return Option.liftPredicate(
    {
      destination: file.destination,
      text,
    },
    () => {
      return !Option.contains(before, text);
    },
  );
});

/**
 * The rule files whose source text differs from what the target holds now, with the new text.
 */
const changedRules = Effect.fnUntraced(function* (target: string, files: readonly RuleFile[]) {
  const found = yield* Effect.forEach(
    files,
    (file) => {
      return changedRule(target, file);
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(found);
});

/**
 * What {@link clearTarget} clears a target for: the owner's manifest as it was read (`readManifest`), whether another
 * owner has a manifest there, and the files the run writes.
 */
interface Cleared {
  readonly files: readonly RuleFile[];
  readonly isShared: boolean;
  readonly previous: Option.Option<Option.Option<readonly string[]>>;
}

/**
 * Clears what the owner wrote before: the files its manifest lists and the run no longer writes, or, in a target that
 * had no manifest at all (written by an older kit), what no manifest lists, once ({@link removeUnlisted}). An own
 * manifest that is there but cannot be read lists nothing, so nothing is removed for it.
 */
const clearTarget = Effect.fnUntraced(function* (target: string, { files, isShared, previous }: Cleared) {
  if (Option.isNone(previous) && !isShared) {
    return yield* removeUnlisted(target);
  }

  const kept = Array.map(files, (file) => {
    return file.destination;
  });

  return yield* removeStale(target, Option.getOrElse(Option.flatten(previous), Array.empty<string>), kept);
});

/**
 * Copies the rule files into the target, byte for byte.
 */
const copyRules = Effect.fnUntraced(function* (target: string, files: readonly RuleFile[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    files,
    (file) => {
      const destination = path.join(target, file.destination);

      return Effect.andThen(
        fileSystem.makeDirectory(path.dirname(destination), {
          recursive: true,
        }),
        fileSystem.copyFile(file.source, destination),
      );
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Records the given paths below the target in the owner's manifest; with none, removes the manifest.
 */
const recordRules = Effect.fnUntraced(function* (target: string, manifestFile: string, destinations: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = path.join(target, manifestFile);

  if (Array.isReadonlyArrayEmpty(destinations)) {
    return yield* fileSystem.remove(manifest, {
      force: true,
    });
  }

  yield* fileSystem.makeDirectory(target, {
    recursive: true,
  });

  return yield* writeManifest(manifest, destinations);
});

/**
 * Clears and fills the target for an owner, its manifest always listing every file of the owner the target may hold:
 * first the files the run writes together with those the manifest listed before, so that from the first copied file on
 * a sync of another owner finds it listed and a sync that ends before it removed what the run no longer writes leaves
 * those files listed for the next one to remove; then, once they are removed, the files the run writes alone.
 */
const fillTarget = Effect.fnUntraced(function* (target: string, manifestFile: string, files: readonly RuleFile[]) {
  const path = yield* Path.Path;
  const previous = yield* readManifest(path.join(target, manifestFile));
  const isShared = yield* hasOtherManifest(target, manifestFile);
  const listedBefore = Option.getOrElse(Option.flatten(previous), Array.empty<string>);

  const destinations = Array.map(files, (file) => {
    return file.destination;
  });

  yield* recordRules(target, manifestFile, Array.union(destinations, listedBefore));
  yield* clearTarget(target, {
    files,
    isShared,
    previous,
  });

  if (Array.isReadonlyArrayNonEmpty(Array.difference(listedBefore, destinations))) {
    yield* recordRules(target, manifestFile, destinations);
  }

  yield* copyRules(target, files);
});

/**
 * What a refill changes in a target: the rules that are new or whose text changed, and the rules the owner wrote before
 * and no longer writes, by their paths below the target.
 */
export interface RefilledTarget {
  readonly changed: readonly ChangedRule[];
  readonly removed: readonly string[];
}

/**
 * The rules the owner's manifest lists and the run no longer writes.
 */
const removedRules = Effect.fnUntraced(function* (target: string, manifestFile: string, files: readonly RuleFile[]) {
  const path = yield* Path.Path;
  const previous = yield* readManifest(path.join(target, manifestFile));

  const destinations = Array.map(files, (file) => {
    return file.destination;
  });

  return pipe(previous, Option.flatten, Option.getOrElse(Array.empty<string>), Array.difference(destinations));
});

/**
 * Writes the given rule files into the target, byte for byte, and records them in the owner's manifest (a file beside
 * them, written atomically), after removing the files this owner wrote before and no longer writes; the files of
 * another owner stay. A target with no manifest, neither this owner's nor another's (written by an older kit), is
 * cleared first of what no manifest lists, once. The manifest is recorded before the target is cleared and filled
 * ({@link fillTarget}), so two owners that fill one target at once, in one hook call or in two sessions, keep each
 * other's files (`removeUnlisted`), and a sync that is interrupted leaves no file behind that no manifest lists. A
 * target that ends up holding nothing is removed. Nothing outside the target is touched. Returns what it changes (the
 * rules that are new or whose text changed, and those it removes); under a dry run (`DryRun`) it only returns them, and
 * writes nothing.
 */
export const refillTarget = Effect.fn('refillTarget')(function* (target: string, files: readonly RuleFile[], owner: string) {
  const changed = yield* changedRules(target, files);
  const removed = yield* removedRules(target, manifestName(owner), files);

  yield* unlessDryRun(Effect.andThen(fillTarget(target, manifestName(owner), files), removeIfEmpty(target)), undefined);

  const refilled: RefilledTarget = {
    changed,
    removed,
  };

  return refilled;
});
