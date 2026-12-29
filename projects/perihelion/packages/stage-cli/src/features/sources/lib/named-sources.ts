import { Array, Boolean, Effect, FileSystem, Function, Option, Path, pipe, Result, String, Tuple } from 'effect';

import { ownSources } from '#src/features/sources/lib/own-sources.ts';
import { repositoryFolder } from '#src/features/sources/lib/source-git.ts';
import { SourcesMissing, SourcesOutside } from '#src/features/sources/model/source-failures.ts';
import { languageOf } from '#src/features/sources/model/source-language.ts';

/**
 * The folders of the stage's C++, C# and HLSL, the only ones its commands read sources from and write them in.
 */
export const SOURCE_FOLDERS = ['Shaders', 'Source'];

/**
 * A file that the reflection tool writes.
 */
const GENERATED_FILE = /\.(?:gen\.cpp|generated\.h)$/u;

/**
 * Whether a file is written in C++, C# or HLSL, by a person.
 */
const isSource = (file: string) => {
  return Option.isSome(languageOf(file)) && !GENERATED_FILE.test(file);
};

/**
 * Whether a name may name sources: one itself, or a folder, which
 * has no ending. Any other file is none of them, there or not.
 */
const mayNameSources = (path: Path.Path) => {
  return (name: string) => {
    return isSource(name) || String.isEmpty(path.extname(name));
  };
};

/**
 * Whether a place is a folder or lies in it.
 */
const isWithin = (path: Path.Path, place: string, folder: string) => {
  const way = path.relative(folder, place);

  return !path.isAbsolute(way) && !/^\.\.(?:$|[/\\])/u.test(way);
};

/**
 * A file or folder a person named, and where it stands.
 */
interface NamedPlace {
  readonly name: string;
  readonly place: string;
}

/**
 * Whether a file or folder is there; one below what has become a file
 * is not, which the system tells apart from a name it does not find.
 */
const isThere = Effect.fnUntraced(function* (place: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.exists(place).pipe(Effect.catchReason('PlatformError', 'BadResource', Function.constant(Effect.succeed(false))));
});

/**
 * The place of a file or folder a person named, from the stage's folder or, as git
 * names it, from the repository's; fails with the name where there is no such file.
 */
const placeOf = (folders: readonly string[]) => {
  return Effect.fnUntraced(function* (name: string) {
    const path = yield* Path.Path;

    const candidates = Array.map(folders, (folder) => {
      return path.resolve(folder, name);
    });

    const place = yield* Effect.findFirst(candidates, isThere);

    return Option.match(place, {
      onNone: () => {
        return Result.fail(name);
      },
      onSome: (found) => {
        return Result.succeed<NamedPlace>({
          name,
          place: found,
        });
      },
    });
  });
};

/**
 * The folders on the way to a place, the topmost first and the place itself last.
 */
const wayDownTo = (path: Path.Path, place: string): readonly string[] => {
  const up = Array.unfold(Option.some(place), (reached) => {
    return Option.map(reached, (current) => {
      const above = Option.liftPredicate(path.dirname(current), (folder) => {
        return folder !== current;
      });

      return Tuple.make(current, above);
    });
  });

  return Array.reverse(up);
};

/**
 * A place as the stage's folder holds it, none for one outside it. A name may lead into the stage through a link, as
 * one below a linked home folder does. From the first folder on its way that stands in the stage, the way is kept as it
 * is named, so a link among the sources is still seen as one.
 */
const placeInStage = (root: string) => {
  return Effect.fnUntraced(function* (place: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const stage = yield* fileSystem.realPath(root);

    return yield* Effect.findFirstFilter(wayDownTo(path, place), (folder) => {
      return Effect.map(fileSystem.realPath(folder), (real) => {
        if (!isWithin(path, real, stage)) {
          return Result.failVoid;
        }

        return Result.succeed(path.join(root, path.relative(stage, real), path.relative(folder, place)));
      });
    });
  });
};

/**
 * Where the files and folders a person named stand: the places in the stage's
 * folder, and the names of those outside it and of those that are not there.
 */
interface FoundPlaces {
  readonly missing: readonly string[];
  readonly outside: readonly string[];
  readonly places: readonly string[];
}

/**
 * Looks for the files and folders a person named that may be sources; the names of any others are left out.
 */
const findPlaces = Effect.fnUntraced(function* (root: string, names: readonly string[]) {
  const path = yield* Path.Path;
  const repository = yield* repositoryFolder(root);

  const looked = yield* Effect.forEach(Array.filter(names, mayNameSources(path)), placeOf([root, repository]), {
    concurrency: 1,
  });

  const [there, missing] = Array.separate(looked);

  const placed = yield* Effect.forEach(
    there,
    ({ name, place }) => {
      return Effect.map(placeInStage(root)(place), Result.fromOption(Function.constant(name)));
    },
    {
      concurrency: 1,
    },
  );

  const [places, outside] = Array.separate(placed);

  const found: FoundPlaces = {
    missing,
    outside,
    places,
  };

  return found;
});

/**
 * The places a person named. Fails with `SourcesMissing` where one is not
 * there, and with `SourcesOutside` where one lies outside the stage's folder.
 */
const requirePlaces = ({ missing, outside, places }: FoundPlaces): Result.Result<readonly string[], SourcesMissing | SourcesOutside> => {
  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return Result.fail(
      SourcesMissing.make({
        message: `no such file: ${Array.join(missing, ', ')}. Name files from the stage's folder or the repository's; \`git diff --name-only --diff-filter=d\` leaves deleted ones out.`,
        names: missing,
      }),
    );
  }

  if (Array.isReadonlyArrayNonEmpty(outside)) {
    return Result.fail(
      SourcesOutside.make({
        message: `outside the stage's folder, whose Source/ and Shaders/ alone are checked: ${Array.join(outside, ', ')}.`,
        names: outside,
      }),
    );
  }

  return Result.succeed(places);
};

/**
 * The part of a place that lies in the source folders: the place itself where it lies
 * in one, the source folders it holds where it is above them, and nothing of any other.
 */
const sourcePlaces = (path: Path.Path, root: string, place: string): readonly string[] => {
  return Array.flatMap(SOURCE_FOLDERS, (name) => {
    const folder = path.join(root, name);

    if (isWithin(path, place, folder)) {
      return [place];
    }

    return Array.filter([folder], (held) => {
      return isWithin(path, held, place);
    });
  });
};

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
 * The stage's own sources at some places of its folder, relative to it, each once, sorted.
 */
const sourcesOf = Effect.fnUntraced(function* (root: string, named: readonly string[]) {
  const path = yield* Path.Path;
  const fileSystem = yield* FileSystem.FileSystem;

  const candidates = Array.flatMap(named, (place) => {
    return sourcePlaces(path, root, place);
  });

  const places = yield* Effect.filter(
    candidates,
    (place) => {
      return fileSystem.exists(place);
    },
    {
      concurrency: 1,
    },
  );

  const sources = yield* Effect.forEach(places, sourcesAt, {
    concurrency: 1,
  });

  const files = Array.map(Array.flatten(sources), (source) => {
    return path.relative(root, source);
  });

  return yield* ownSources(root, pipe(files, Array.dedupe, Array.sort(String.Order)));
});

/**
 * The C++, C# and HLSL files of `Source/` and `Shaders/` that the given files and folders name, relative to
 * the stage's folder, each once, sorted. What a tool writes, what git ignores and files in other languages
 * are left out. Fails with `SourcesMissing` where a source or folder is not there, with `SourcesOutside`
 * where one lies outside the stage, and with `SourcesLinked` where one stands behind a link.
 */
export const namedSources = Effect.fn('namedSources')(function* (root: string, names: readonly string[]) {
  const found = yield* findPlaces(root, names);
  const places = yield* Effect.fromResult(requirePlaces(found));

  return yield* sourcesOf(root, places);
});

/**
 * The files that the given names and {@link stageSources} share, as {@link namedSources} answers
 * them, but for a name that is not there or lies outside the stage, which is passed over: for a
 * caller that hands on every file somebody changed. Passed over too are a folder that holds the
 * whole stage, a link that leads nowhere, though {@link stageSources} fails on one, and a file
 * whose folder is named in another case than it has, which no real path corrects.
 */
export const sourcesAmong = Effect.fn('sourcesAmong')(function* (root: string, names: readonly string[]) {
  const { places } = yield* findPlaces(root, names);

  return yield* sourcesOf(root, places);
});

/**
 * Every C++, C# and HLSL file of the stage, as {@link namedSources} reads its
 * folders. Fails with `SourcesMissing` where one of the folders is not there: a
 * command that read the rest would say that nothing is wrong in what it never saw.
 */
export const stageSources = Effect.fn('stageSources')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const missing = yield* Effect.filter(
    SOURCE_FOLDERS,
    (folder) => {
      return Effect.map(fileSystem.exists(path.join(root, folder)), Boolean.not);
    },
    {
      concurrency: 1,
    },
  );

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* SourcesMissing.make({
      message: `no folder ${Array.join(missing, '/ or ')}/ in the stage, which keeps its sources in Shaders/ and Source/: run it in a whole checkout.`,
      names: missing,
    });
  }

  return yield* namedSources(root, SOURCE_FOLDERS);
});
