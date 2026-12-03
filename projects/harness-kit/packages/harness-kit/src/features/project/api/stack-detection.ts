import { Array, Effect, FileSystem, Function, Option, Path, pipe, Record, Result, String } from 'effect';

import type { DetectRule, PolicyScope, Stacks } from '#src/features/project/model/stacks.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * Folders a marker search never descends into: dependencies and hidden folders such as `.git`.
 */
const SKIPPED_FOLDER = 'node_modules';

/**
 * Whether a marker search descends into a folder of the given name.
 */
const searched = (name: string) => {
  return name !== SKIPPED_FOLDER && !pipe(name, String.startsWith('.'));
};

/**
 * Whether a path is a folder; a path that is missing or cannot be read is none.
 */
const isDirectory = Effect.fnUntraced(function* (candidate: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenUnreadable(fileSystem.stat(candidate));

  return Option.exists(info, (found) => {
    return found.type === 'Directory';
  });
});

/**
 * The folders directly below a folder that a marker search descends into; none when it is missing, cannot be read or is
 * not a folder (`BadResource`: a file, a link that loops). Any other failure to read it (a bad argument, an I/O or
 * unknown error) is a defect.
 */
const subfolders = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const names = yield* fileSystem.readDirectory(folder).pipe(
    Effect.catchReasons('PlatformError', {
      BadResource: () => {
        return Effect.succeed(Array.empty<string>());
      },
      NotFound: () => {
        return Effect.succeed(Array.empty<string>());
      },
      PermissionDenied: () => {
        return Effect.succeed(Array.empty<string>());
      },
    }),
    Effect.orDie,
  );

  const candidates = Array.filterMap(names, (name) => {
    return Result.map(Result.liftPredicate(name, searched, Function.constVoid), (kept) => {
      return path.join(folder, kept);
    });
  });

  return yield* Effect.filter(candidates, isDirectory);
});

/**
 * Whether a folder holds a marker's file, or a folder up to its `depth` below it does; a folder that cannot be read
 * holds nothing.
 */
const holds: (folder: string, rule: DetectRule) => Effect.Effect<boolean, never, FileSystem.FileSystem | Path.Path> = Effect.fnUntraced(function* (folder: string, rule: DetectRule) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const depth = rule.depth ?? 0;

  if (yield* fileSystem.exists(path.join(folder, rule.file)).pipe(Effect.orElseSucceed(Function.constFalse))) {
    return true;
  }

  if (depth === 0) {
    return false;
  }

  const below = yield* subfolders(folder);

  const found = yield* Effect.findFirst(below, (subfolder) => {
    return holds(subfolder, {
      depth: depth - 1,
      file: rule.file,
    });
  });

  return Option.isSome(found);
});

/**
 * Whether a folder holds any of the given markers.
 */
export const detectsAt = Effect.fn('detectsAt')(function* (folder: string, detect: readonly DetectRule[]) {
  const found = yield* Effect.findFirst(detect, (rule) => {
    return holds(folder, rule);
  });

  return Option.isSome(found);
});

/**
 * The stack of a folder: the first of the given stacks, in their written order, whose marker it holds; none when it
 * holds no marker.
 */
export const detectStack = Effect.fn('detectStack')(function* (folder: string, stacks: Stacks) {
  const found = yield* Effect.findFirst(Record.toEntries(stacks), ([, stack]) => {
    return detectsAt(folder, stack.detect);
  });

  return Option.map(found, ([name]) => {
    return name;
  });
});

/**
 * The folders from the given one up to the repository root, nearest first; the folder alone when it does not lie below
 * the root.
 */
const foldersUpTo = (path: Path.Path, folder: string, root: string): readonly string[] => {
  const parent = path.dirname(folder);

  if (folder === root || parent === folder || !liesWithin(path, folder, root)) {
    return [folder];
  }

  return Array.prepend(foldersUpTo(path, parent, root), folder);
};

/**
 * The root of a scope for a folder (the session's, or that of a file a call touches): the nearest folder, from that
 * folder up to the repository root, that holds one of the scope's markers; none when no such folder does, so a Policy of
 * that scope does not run there.
 */
export const scopeRoot = Effect.fn('scopeRoot')(function* (folder: string, root: string, scope: PolicyScope) {
  const path = yield* Path.Path;

  return yield* Effect.findFirst(foldersUpTo(path, folder, root), (candidate) => {
    return detectsAt(candidate, scope.detect);
  });
});
