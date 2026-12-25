import { folderEntries, LookupTable } from '@microeinhundert/effect-kit';
import { gitRun, isIgnored, isUnderGitEntry } from '@microeinhundert/git';
import { Array, ByteSize, Context, Effect, FileSystem, Function, Match, Option, Path, pipe, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { type FileAccess, readableRoot } from '#src/features/claude/model/file-access.ts';
import { FileToolRefused } from '#src/features/claude/model/file-tool-failures.ts';
import { FileContentSchema, FileTools } from '#src/features/claude/model/file-tools.ts';
import { QUICK_TOOL } from '#src/shared/model/tool-deadlines.ts';

/**
 * Largest file Claude reads in one piece; a larger one is searched instead.
 */
const READ_LIMIT = ByteSize.kibibytes(256);

/**
 * Most matching lines one search returns.
 */
const MATCH_LIMIT = 200;

/**
 * Git's exit code for a search that found nothing.
 */
const NO_MATCHES = ChildProcessSpawner.ExitCode(1);

/**
 * The image types Claude is shown as images, by file extension.
 */
const IMAGE_TYPES = LookupTable.make({
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
});

/**
 * A refusal Claude reads as the tool's answer.
 */
const refused = (message: string) => {
  return FileToolRefused.make({
    message,
  });
};

/**
 * The folder of installed packages, which Git ignores and Claude may still read for the APIs of the dependencies.
 */
const DEPENDENCIES = 'node_modules';

/**
 * The name of a repository's folder, or of the file that stands for it in a worktree or a submodule.
 */
const GIT_ENTRY = '.git';

/**
 * A path Claude may name, as resolved against the readable folders.
 */
interface ReadablePath {
  /**
   * The path with its links resolved.
   */
  readonly absolute: string;
  /**
   * The path from the readable folder it lies in, empty for that folder itself.
   */
  readonly relative: string;
  /**
   * The readable folder it lies in: the checkout or the scratch folder, as the task's access names it.
   */
  readonly root: string;
}

/**
 * The path Claude means, with its links resolved, and the readable folder it lies in, or a refusal for a path
 * outside them. Links are resolved on both sides, so a link inside a readable folder cannot lead out of it.
 */
const resolveReadable = Effect.fnUntraced(function* (access: FileAccess, requested: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const absolute = yield* fileSystem.realPath(path.resolve(access.checkout, requested));

  const realAccess: FileAccess = {
    checkout: yield* fileSystem.realPath(access.checkout),
    scratch: yield* fileSystem.realPath(access.scratch),
  };

  const realRoot = yield* Effect.fromOption(readableRoot(realAccess)(absolute), () => {
    return refused(`${requested} lies outside the checkout and the scratch folder.`);
  });

  const root = realRoot === realAccess.checkout ? access.checkout : access.scratch;

  return {
    absolute,
    relative: path.relative(realRoot, absolute),
    root,
  };
});

/**
 * Whether a path of the checkout lies in the installed packages.
 */
const isDependency = (relative: string, separator: string) => {
  return Array.contains(String.split(relative, separator), DEPENDENCIES);
};

/**
 * Whether a path of the checkout is one of Git's own: a `.git`, or what lies in one, in any spelling of letter case,
 * since a file system that does not tell them apart opens `.git` for `.GIT` and keeps the spelling it was asked for.
 */
const isGitFile = (relative: string, separator: string) => {
  return pipe(String.split(relative, separator), Array.map(String.toLowerCase), Array.contains(GIT_ENTRY));
};

/**
 * A readable path that is none of the checkout's Git files, a nested repository's and a submodule's among them: those
 * hold credentials (`actions/checkout` keeps the job's token in `.git/config`), and Git does not call them ignored.
 */
const resolveOutsideGit = Effect.fnUntraced(function* (access: FileAccess, requested: string) {
  const path = yield* Path.Path;
  const resolved = yield* resolveReadable(access, requested);

  if (resolved.root === access.checkout && isGitFile(resolved.relative, path.sep)) {
    return yield* refused(`${requested} is one of Git's own files (\`.git\`), which are not read, since they can hold credentials.`);
  }

  return resolved;
});

/**
 * A folder as it is, and the folder that holds anything else.
 */
const holdingFolder = Effect.fnUntraced(function* (absolute: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.stat(absolute);

  if (info.type !== 'Directory') {
    return path.dirname(absolute);
  }

  return absolute;
});

/**
 * What stands for Git's answer where Git refuses to say whether it ignores a path, told by the file system and never by
 * Git's words. With a `.git` entry in the path's folder or above it, what Git ignores stays open, so this fails with
 * the refusal. With none, the path is taken to lie in no repository, which ignores nothing, although a `GIT_DIR`
 * inherited from a hook names one without an entry. The walk starts at the path and not at the checkout, which may be
 * no repository and hold one.
 */
const ignoredWhereGitRefuses = Effect.fnUntraced(function* (absolute: string, refusal: string) {
  const folder = yield* holdingFolder(absolute);
  const inRepository = yield* isUnderGitEntry(folder);

  if (inRepository) {
    return yield* refused(refusal);
  }

  return false;
});

/**
 * Whether Git ignores a path, asked at the checkout's root, for the paths that may hold local secrets: those of the
 * checkout outside the installed packages, and false for any other. Where Git refuses, `ignoredWhereGitRefuses`
 * answers, failing with `refusal` where it cannot (a repository of another user, one it cannot read, one inside a
 * checkout that is none).
 */
const ignoredByGit = Effect.fnUntraced(function* (access: FileAccess, resolved: ReadablePath, refusal: string) {
  const path = yield* Path.Path;

  if (resolved.root !== access.checkout || isDependency(resolved.relative, path.sep)) {
    return false;
  }

  return yield* isIgnored(resolved.root, resolved.relative || '.', QUICK_TOOL).pipe(
    Effect.catchReason('GitFailed', 'GitRefused', () => {
      return ignoredWhereGitRefuses(resolved.absolute, refusal);
    }),
  );
});

/**
 * A file Claude may read: a readable path that is none of Git's own files, refused when it lies in the checkout and
 * Git ignores it, outside the installed packages; local secrets such as `.dev.vars` and `.env` live there. It is
 * refused too where Git cannot say whether it is ignored (`ignoredByGit`).
 */
const resolveFile = Effect.fnUntraced(function* (access: FileAccess, requested: string) {
  const resolved = yield* resolveOutsideGit(access, requested);
  const isSecret = yield* ignoredByGit(access, resolved, `Git could not say whether ${requested} is ignored, so it is not read: an ignored file may hold local secrets.`);

  if (isSecret) {
    return yield* refused(`${requested} is ignored by Git, like local secrets and build output; read the files Git tracks.`);
  }

  return resolved;
});

/**
 * The image type of a file extension, if it is one Claude is shown as an image.
 */
const imageTypeOf = (extension: string) => {
  return IMAGE_TYPES.lookup(extension);
};

/**
 * Reads a file as text, or as an image when it is a PNG or JPEG.
 */
const readFile = Effect.fnUntraced(function* (access: FileAccess, requested: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { absolute } = yield* resolveFile(access, requested);
  const info = yield* fileSystem.stat(absolute);

  if (info.type === 'Directory' || !ByteSize.isLessThanOrEqualTo(info.size, READ_LIMIT)) {
    return yield* refused(`${requested} is a folder or larger than ${ByteSize.format(READ_LIMIT)}; list or search it instead.`);
  }

  const imageType = imageTypeOf(String.toLowerCase(path.extname(absolute)));

  if (Option.isSome(imageType)) {
    return FileContentSchema.cases.Image.make({
      data: yield* fileSystem.readFile(absolute),
      mediaType: imageType.value,
    });
  }

  return FileContentSchema.cases.Text.make({
    text: yield* fileSystem.readFileString(absolute),
  });
});

/**
 * How a folder entry is listed: a folder with a trailing slash, anything else by its bare name.
 */
const entryName = ({ name, type }: FileSystem.DirectoryEntry) => {
  return Match.value(type).pipe(
    Match.when('Directory', () => {
      return `${name}/`;
    }),
    Match.orElse(Function.constant(name)),
  );
};

/**
 * Lists a folder's entries, sorted, each folder marked with a trailing slash; a symbolic link is listed by its bare
 * name, whatever it names. A `.git` folder of the checkout is named among its folder's entries and is not listed into.
 */
const listFiles = Effect.fnUntraced(function* (access: FileAccess, requested: string) {
  const { absolute } = yield* resolveOutsideGit(access, requested);
  const entries = yield* folderEntries(absolute);

  return Array.sort(Array.map(entries, entryName), String.Order);
});

/**
 * Git's search over a folder of a readable root: in the checkout it skips what Git ignores, in the scratch folder it
 * searches everything.
 */
const searchArguments = (pattern: string, folder: string, ignoresGitIgnored: boolean) => {
  const ignored = ignoresGitIgnored ? ['--exclude-standard'] : [];

  return ['grep', '--no-index', ...ignored, '-n', '-I', '-E', '-e', pattern, '--', folder];
};

/**
 * The matching lines of a search, at most `MATCH_LIMIT`, each starting with a path `read_file` takes, and saying
 * when more were found.
 */
const matchList = (stdout: string, pathPrefix: string) => {
  const lines = pipe(
    stdout,
    String.trimEnd,
    String.split('\n'),
    Array.map((line) => {
      return String.concat(pathPrefix, line);
    }),
  );

  if (lines.length <= MATCH_LIMIT) {
    return Array.join(lines, '\n');
  }

  return `${Array.join(Array.take(lines, MATCH_LIMIT), '\n')}\n… ${lines.length - MATCH_LIMIT} more matching lines; narrow the search.`;
};

/**
 * What a match's path starts with: nothing in the checkout, whose relative paths `read_file` resolves, and the
 * folder itself elsewhere.
 */
const matchPathPrefix = (root: string, checkout: string) => {
  if (root === checkout) {
    return '';
  }

  return `${root}/`;
};

/**
 * Searches the files under a folder for an extended regular expression. Where Git cannot say what it ignores in the
 * folder, the search is refused: it would not know all that a repository ignores there, and reports nothing of it.
 */
const searchFiles = Effect.fnUntraced(function* (access: FileAccess, requested: string, pattern: string) {
  const resolved = yield* resolveReadable(access, requested);

  // Only the refusal matters here: what Git ignores, the search itself leaves out (`--exclude-standard`).
  yield* ignoredByGit(access, resolved, `Git could not say what it ignores in ${requested}, so it is not searched: a search could print ignored files.`);

  const { relative, root } = resolved;
  const args = searchArguments(pattern, relative || '.', root === access.checkout);

  const run = yield* gitRun(root, args, QUICK_TOOL);

  if (run.exitCode === NO_MATCHES) {
    return 'No matches.';
  }

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* refused(String.concat(run.stdout, run.stderr));
  }

  return matchList(run.stdout, matchPathPrefix(root, access.checkout));
});

/**
 * A file system or process failure, as a refusal Claude reads.
 */
const asRefusal = <Success, Services>(
  effect: Effect.Effect<
    Success,
    | FileToolRefused
    | {
        readonly message: string;
      },
    Services
  >,
) => {
  return Effect.mapError(effect, (failure) => {
    return refused(failure.message);
  });
};

/**
 * The handlers of the file tools for one task, reading only what the task's access allows.
 */
export const fileToolHandlers = (access: FileAccess) => {
  return FileTools.toHandlers(
    Effect.gen(function* () {
      const services = yield* Effect.map(Effect.context<ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path));

      return FileTools.of({
        list_files: ({ path }) => {
          return Effect.provideContext(asRefusal(listFiles(access, path)), services);
        },
        read_file: ({ path }) => {
          return Effect.provideContext(asRefusal(readFile(access, path)), services);
        },
        search_files: ({ path, pattern }) => {
          return Effect.provideContext(asRefusal(searchFiles(access, path, pattern)), services);
        },
      });
    }),
  );
};
