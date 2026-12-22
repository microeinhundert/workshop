import { Array, Effect, FileSystem, Function, Option, Path, pipe, Result, String, Tuple } from 'effect';

import { CommentSourcesMissing } from '#src/features/comments/model/comment-failures.ts';
import { languageOf } from '#src/features/comments/model/source-language.ts';

/**
 * Whether a file is written in C++, C# or HLSL.
 */
const isSource = (file: string) => {
  return Option.isSome(languageOf(file));
};

/**
 * The folder that holds another, none for the root of the file system.
 */
const parentOf = (path: Path.Path, folder: string) => {
  return Option.liftPredicate(path.dirname(folder), (parent) => {
    return parent !== folder;
  });
};

/**
 * A folder and those it lies in, itself first: a file is named from the stage's folder, or as git names it, from the
 * repository's.
 */
const withParents = (path: Path.Path, folder: string): readonly string[] => {
  return Array.unfold(
    Option.some(folder),
    Option.map((current) => {
      return Tuple.make(current, parentOf(path, current));
    }),
  );
};

/**
 * Where a file or folder named for the check stands; fails with its name where there is no such file.
 */
const placeOf = Effect.fnUntraced(function* (root: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const candidates = Array.map(withParents(path, root), (folder) => {
    return path.resolve(folder, name);
  });

  const place = yield* Effect.findFirst(candidates, (candidate) => {
    return fileSystem.exists(candidate);
  });

  return Result.fromOption(place, Function.constant(name));
});

/**
 * The sources at a place: every one below a folder, or the file itself where it is one.
 */
const sourcesAt = Effect.fnUntraced(function* (place: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { type } = yield* fileSystem.stat(place);

  if (type !== 'Directory') {
    return Array.filter([place], isSource);
  }

  const entries = yield* fileSystem.readDirectory(place, {
    recursive: true,
  });

  return Array.filterMap(entries, (entry) => {
    if (!isSource(entry)) {
      return Result.failVoid;
    }

    return Result.succeed(path.join(place, entry));
  });
});

/**
 * Whether a name that names no file is one the check should have read: a source, or a folder, which has no ending. Any
 * other file is none of the check's, there or not.
 */
const isMissed = (path: Path.Path) => {
  return (name: string) => {
    return isSource(name) || String.isEmpty(path.extname(name));
  };
};

/**
 * The places of the files and folders named for the check. Fails with `CommentSourcesMissing` where a source or a
 * folder is not there.
 */
const placesOf = Effect.fnUntraced(function* (root: string, names: readonly string[]) {
  const path = yield* Path.Path;

  const found = yield* Effect.forEach(
    names,
    (name) => {
      return placeOf(root, name);
    },
    {
      concurrency: 1,
    },
  );

  const [places, absent] = Array.separate(found);
  const missed = Array.filter(absent, isMissed(path));

  if (Array.isReadonlyArrayNonEmpty(missed)) {
    return yield* CommentSourcesMissing.make({
      message: `comments: no such file: ${Array.join(missed, ', ')}. Name files from the stage's folder or the repository's; \`git diff --name-only --diff-filter=d\` leaves deleted ones out.`,
      names: missed,
    });
  }

  return places;
});

/**
 * The C++, C# and HLSL files that the given files and folders name, relative to the stage's folder, each once, sorted;
 * a file in another language is left out. Fails with `CommentSourcesMissing` where a source or folder is not there.
 */
export const namedSources = Effect.fn('namedSources')(function* (root: string, names: readonly string[]) {
  const path = yield* Path.Path;
  const places = yield* placesOf(root, names);

  const sources = yield* Effect.forEach(places, sourcesAt, {
    concurrency: 1,
  });

  return pipe(
    Array.flatten(sources),
    Array.map((source) => {
      return path.relative(root, source);
    }),
    Array.dedupe,
    Array.sort(String.Order),
  );
});
