import { Array, Effect, FileSystem, Option, Order, Path, String } from 'effect';

import { hasOtherManifest, manifestName, readManifest, removeIfEmpty, removeStale, writeManifest } from '#src/features/rules/api/rule-manifest.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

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
    return Option.some(`${folder} is not a directory`);
  }

  const real = yield* realOrGiven(folder);
  const { config, home } = yield* HOME_AND_CONFIG;

  if (Option.contains(home, real)) {
    return Option.some(`${folder} is the home folder`);
  }

  if (
    Option.exists(config, (found) => {
      return liesWithin(path, real, found);
    })
  ) {
    return Option.some(`${folder} is the Claude Code configuration folder or lies inside it`);
  }

  return Option.none<string>();
});

/**
 * The rule files directly in a folder, every regular `*.md` file by name; none when the folder does not exist.
 */
export const ruleFilesIn = Effect.fn('ruleFilesIn')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const exists = yield* fileSystem.exists(folder);

  if (!exists) {
    return Option.none<readonly string[]>();
  }

  const names = yield* fileSystem.readDirectory(folder);

  const files = yield* Effect.filter(Array.filter(names, String.endsWith('.md')), (name) => {
    return Effect.map(fileSystem.stat(path.join(folder, name)), (info) => {
      return info.type === 'File';
    });
  });

  return Option.some<readonly string[]>(Array.sort(files, Order.String));
});

/**
 * A rule file that is new or whose text differs from the one in the target: its path below the target and its new text.
 */
export interface ChangedRule {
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
 * Clears what the owner wrote before: the files its manifest lists and the run no longer writes, or, in a target with
 * no manifest at all (written by an older kit), everything, once.
 */
const clearTarget = Effect.fnUntraced(function* (target: string, manifestFile: string, files: readonly RuleFile[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const previous = yield* readManifest(path.join(target, manifestFile));
  const shared = yield* hasOtherManifest(target, manifestFile);

  if (Option.isNone(previous) && !shared) {
    return yield* fileSystem.remove(target, {
      force: true,
      recursive: true,
    });
  }

  const kept = Array.map(files, (file) => {
    return file.destination;
  });

  return yield* removeStale(target, Option.getOrElse(previous, Array.empty<string>), kept);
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
 * Records the written files in the owner's manifest; with none written, removes the manifest and a target that holds
 * nothing else.
 */
const recordRules = Effect.fnUntraced(function* (target: string, manifestFile: string, files: readonly RuleFile[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = path.join(target, manifestFile);

  if (Array.isReadonlyArrayEmpty(files)) {
    yield* fileSystem.remove(manifest, {
      force: true,
    });
    yield* removeIfEmpty(target);

    return;
  }

  yield* writeManifest(
    manifest,
    Array.map(files, (file) => {
      return file.destination;
    }),
  );
});

/**
 * Writes the given rule files into the target, byte for byte, and records them in the owner's manifest (a file beside
 * them), after removing the files this owner wrote before and no longer writes; the files of another owner stay. A
 * target with no manifest, neither this owner's nor another's (written by an older kit), is emptied first, once. A
 * target that ends up holding nothing is removed. Nothing outside the target is touched. Returns the rules that are new
 * or whose text changed.
 */
export const refillTarget = Effect.fn('refillTarget')(function* (target: string, files: readonly RuleFile[], owner: string) {
  const manifestFile = manifestName(owner);
  const changed = yield* changedRules(target, files);

  yield* clearTarget(target, manifestFile, files);
  yield* copyRules(target, files);
  yield* recordRules(target, manifestFile, files);

  return changed;
});
