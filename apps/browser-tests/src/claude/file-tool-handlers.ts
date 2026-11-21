import { Array, ByteSize, Context, Effect, FileSystem, Option, Path, Record, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { type FileAccess, readableRoot } from '#src/claude/file-access.ts';
import { FileContentSchema, FileToolRefused, FileTools } from '#src/claude/file-tools.ts';
import { runTool, TOOL_SHUTDOWN_GRACE } from '#src/tools/tool-run.ts';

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
const IMAGE_TYPES: Readonly<Record<string, 'image/jpeg' | 'image/png'>> = { '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png' };

/**
 * A refusal Claude reads as the tool's answer.
 */
const refused = (message: string) => {
  return FileToolRefused.make({ message });
};

/**
 * The absolute path Claude means and the readable folder it lies in, or a refusal for a path outside them.
 */
const resolveReadable = Effect.fnUntraced(function* (access: FileAccess, requested: string) {
  const path = yield* Path.Path;
  const absolute = path.resolve(access.checkout, requested);

  const root = yield* Effect.mapError(Effect.fromOption(readableRoot(access)(absolute)), () => {
    return refused(`${requested} lies outside the checkout and the scratch folder.`);
  });

  return { absolute, root };
});

/**
 * Reads a file as text, or as an image when it is a PNG or JPEG.
 */
const readFile = Effect.fnUntraced(function* (access: FileAccess, requested: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { absolute } = yield* resolveReadable(access, requested);
  const info = yield* fileSystem.stat(absolute);

  if (info.type === 'Directory' || !ByteSize.isLessThanOrEqualTo(info.size, READ_LIMIT)) {
    return yield* refused(`${requested} is a folder or larger than ${ByteSize.format(READ_LIMIT)}; list or search it instead.`);
  }

  const imageType = Record.get(IMAGE_TYPES, String.toLowerCase(path.extname(absolute)));

  if (Option.isSome(imageType)) {
    return FileContentSchema.cases.Image.make({ data: yield* fileSystem.readFile(absolute), mediaType: imageType.value });
  }

  return FileContentSchema.cases.Text.make({ text: yield* fileSystem.readFileString(absolute) });
});

/**
 * Lists a folder's entries, sorted, each folder marked with a trailing slash.
 */
const listFiles = Effect.fnUntraced(function* (access: FileAccess, requested: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { absolute } = yield* resolveReadable(access, requested);
  const names = yield* fileSystem.readDirectory(absolute);

  const entries = yield* Effect.forEach(
    names,
    (name) => {
      return Effect.map(fileSystem.stat(path.join(absolute, name)), (info) => {
        if (info.type === 'Directory') {
          return `${name}/`;
        }

        return name;
      });
    },
    { concurrency: 8 },
  );

  return Array.sort(entries, String.Order);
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
  const lines = Array.map(String.split(String.trimEnd(stdout), '\n'), (line) => {
    return `${pathPrefix}${line}`;
  });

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
 * Searches the files under a folder for an extended regular expression.
 */
const searchFiles = Effect.fnUntraced(function* (access: FileAccess, requested: string, pattern: string) {
  const path = yield* Path.Path;
  const { absolute, root } = yield* resolveReadable(access, requested);
  const args = searchArguments(pattern, path.relative(root, absolute) || '.', root === access.checkout);
  const run = yield* runTool('git grep', ChildProcess.make('git', args, { cwd: root, forceKillAfter: TOOL_SHUTDOWN_GRACE }));

  if (run.exitCode === NO_MATCHES) {
    return 'No matches.';
  }

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* refused(run.output);
  }

  return matchList(run.stdout, matchPathPrefix(root, access.checkout));
});

/**
 * A file system or process failure, as a refusal Claude reads.
 */
const asRefusal = <Success, Services>(effect: Effect.Effect<Success, FileToolRefused | { readonly message: string }, Services>) => {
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
      const services = yield* Effect.map(
        Effect.context<ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path>(),
        Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path),
      );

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
