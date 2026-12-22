import { gitStdout } from '@microeinhundert/git';
import { Array, Effect, FileSystem, Option, Path, pipe, Result, String } from 'effect';

import { askGit, GIT_DEADLINE, repositoryFolder } from '#src/features/comments/lib/comment-git.ts';
import { CommentSourcesMissing, CommentSourcesOutside } from '#src/features/comments/model/comment-failures.ts';
import { languageOf } from '#src/features/comments/model/source-language.ts';

/**
 * The folders of the stage's C++, C# and HLSL, the only ones the check reads and writes.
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
 * Whether a name may name sources: one itself, or a folder, which has no ending. Any other file is none of the check's,
 * there or not.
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
 * A file or folder named for the check, and where it stands.
 */
interface NamedPlace {
  readonly name: string;
  readonly place: string;
}

/**
 * The place of a file or folder named for the check, from the stage's folder or, as git names it, from the
 * repository's; fails with the name where there is no such file.
 */
const placeOf = (folders: readonly string[]) => {
  return Effect.fnUntraced(function* (name: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const candidates = Array.map(folders, (folder) => {
      return path.resolve(folder, name);
    });

    const place = yield* Effect.findFirst(candidates, (candidate) => {
      return fileSystem.exists(candidate);
    });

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
 * The places of the files and folders named for the check. Fails with `CommentSourcesMissing` where one is not there,
 * and with `CommentSourcesOutside` where one lies outside the stage's folder.
 */
const placesOf = Effect.fnUntraced(function* (root: string, names: readonly string[]) {
  const path = yield* Path.Path;
  const repository = yield* repositoryFolder(root);

  const found = yield* Effect.forEach(names, placeOf([root, repository]), {
    concurrency: 1,
  });

  const [places, missing] = Array.separate(found);

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* CommentSourcesMissing.make({
      message: `comments: no such file: ${Array.join(missing, ', ')}. Name files from the stage's folder or the repository's; \`git diff --name-only --diff-filter=d\` leaves deleted ones out.`,
      names: missing,
    });
  }

  const outside = Array.filterMap(places, ({ name, place }) => {
    if (isWithin(path, place, root)) {
      return Result.failVoid;
    }

    return Result.succeed(name);
  });

  if (Array.isReadonlyArrayNonEmpty(outside)) {
    return yield* CommentSourcesOutside.make({
      message: `comments: outside the stage's folder, whose Source/ and Shaders/ alone are checked: ${Array.join(outside, ', ')}.`,
      names: outside,
    });
  }

  return Array.map(places, ({ place }) => {
    return place;
  });
});

/**
 * The part of a place that lies in the source folders: the place itself where it lies in one, the source folders it
 * holds where it is above them, and nothing of any other.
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
 * The files git does not ignore among some, which are none of the project's sources where it does. It is asked for a
 * list that it ends each name of with a NUL, since it would quote a name such as one with a quote in it otherwise.
 */
const withoutIgnored = Effect.fnUntraced(function* (root: string, files: readonly string[]) {
  if (Array.isReadonlyArrayEmpty(files)) {
    return files;
  }

  const ignored = yield* gitStdout(root, ['--literal-pathspecs', 'ls-files', '--others', '--ignored', '--exclude-standard', '-z', '--', ...files], GIT_DEADLINE).pipe(askGit());

  return Array.difference(files, String.split(ignored, '\0'));
});

/**
 * The C++, C# and HLSL files of `Source/` and `Shaders/` that the given files and folders name, relative to the stage's
 * folder, each once, sorted. What a tool writes, what git ignores and files in other languages are left out. Fails with
 * `CommentSourcesMissing` where a source or folder is not there, and with `CommentSourcesOutside` where one lies
 * outside the stage.
 */
export const namedSources = Effect.fn('namedSources')(function* (root: string, names: readonly string[]) {
  const path = yield* Path.Path;
  const fileSystem = yield* FileSystem.FileSystem;
  const named = yield* placesOf(root, Array.filter(names, mayNameSources(path)));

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

  return yield* withoutIgnored(root, pipe(files, Array.dedupe, Array.sort(String.Order)));
});
