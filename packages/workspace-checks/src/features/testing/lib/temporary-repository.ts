import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Path, Predicate, Record, Schema } from 'effect';
import { ChildProcess } from 'effect/process';

import { RepositoryUnprepared } from '#src/features/testing/lib/testing-failures.ts';

/**
 * The files of a temporary repository, by path relative to its root: a string is written verbatim, any other JSON value
 * as a manifest, indented by two spaces and ended by a line break as npm writes one.
 */
export type FileTree = {
  readonly [Key in string]: Schema.Json;
};

/**
 * Symbolic links of a temporary repository, by path relative to its root, each with the target it points at.
 */
export type LinkTree = {
  readonly [Key in string]: string;
};

/**
 * What a temporary repository holds besides the files git tracks.
 */
export interface RepositoryExtras {
  /**
   * Symbolic links, staged with the files.
   */
  readonly links?: LinkTree;
  /**
   * Files written after the others are staged, which git lists as untracked.
   */
  readonly untracked?: FileTree;
}

/**
 * JSON as text, indented by two spaces as npm writes manifests.
 */
const JsonTextSchema = Schema.fromJsonString(Schema.Json, {
  space: 2,
});

/**
 * Encodes JSON as text.
 */
const encodeJsonText = Schema.encodeEffect(JsonTextSchema);

/**
 * The text a file of a tree holds.
 */
const fileText = (content: Schema.Json) => {
  if (Predicate.isString(content)) {
    return Effect.succeed(content);
  }

  return Effect.map(encodeJsonText(content), (encoded) => {
    return `${encoded}\n`;
  });
};

/**
 * Writes the files of a tree below a root, creating their folders.
 */
const writeTree = Effect.fnUntraced(function* (root: string, files: FileTree) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    Record.toEntries(files),
    ([file, content]) => {
      return Effect.gen(function* () {
        const text = yield* fileText(content);
        const target = path.join(root, file);

        yield* fileSystem.makeDirectory(path.dirname(target), {
          recursive: true,
        });

        yield* fileSystem.writeFileString(target, text);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Makes the symbolic links of a tree below a root, creating their folders.
 */
const writeLinks = Effect.fnUntraced(function* (root: string, links: LinkTree) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    Record.toEntries(links),
    ([link, target]) => {
      return Effect.gen(function* () {
        const absolute = path.join(root, link);

        yield* fileSystem.makeDirectory(path.dirname(absolute), {
          recursive: true,
        });

        yield* fileSystem.symlink(target, absolute);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The variables that point git at another repository, index or work tree, or add configuration, which a git hook
 * running the tests sets: each is removed, so git acts on the temporary repository alone.
 */
const REDIRECTING_GIT = {
  GIT_ALTERNATE_OBJECT_DIRECTORIES: undefined,
  GIT_COMMON_DIR: undefined,
  GIT_CONFIG: undefined,
  GIT_CONFIG_PARAMETERS: undefined,
  GIT_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_NAMESPACE: undefined,
  GIT_OBJECT_DIRECTORY: undefined,
  GIT_PREFIX: undefined,
  GIT_WORK_TREE: undefined,
} as const satisfies { readonly [Name in string]: undefined };

/**
 * Runs git in the root with no configuration of the machine's: no system configuration and an empty global one of its
 * own, so the machine's settings (hooks, a default branch) do not change what the repository holds.
 */
const prepareWithGit = Effect.fnUntraced(function* (root: string, args: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  const run = yield* Effect.scoped(
    Effect.flatMap(fileSystem.makeTempFileScoped(), (globalConfig) => {
      return runProcess(
        ChildProcess.make('git', args, {
          cwd: root,
          env: {
            ...REDIRECTING_GIT,
            GIT_CONFIG_GLOBAL: globalConfig,
            GIT_CONFIG_NOSYSTEM: '1',
          },
          extendEnv: true,
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        }),
      );
    }),
  );

  if (run.exitCode !== 0) {
    return yield* RepositoryUnprepared.make({
      message: `git ${Array.join(args, ' ')} exited with ${run.exitCode} in ${root}`,
      stderr: run.stderr,
    });
  }
});

/**
 * A git repository in a temporary folder, removed when the caller's scope closes: the given files and links staged, as
 * a consumer's repository holds them before a commit, then the untracked files beside them. Its path is the resolved
 * one, since the temporary folder is reached through a symbolic link on macOS.
 */
export const temporaryRepository = Effect.fn('temporaryRepository')(function* (files: FileTree, extras: RepositoryExtras = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const made = yield* fileSystem.makeTempDirectoryScoped();
  const root = yield* fileSystem.realPath(made);

  yield* writeTree(root, files);
  yield* writeLinks(root, extras.links ?? {});
  yield* prepareWithGit(root, ['init', '--quiet']);
  yield* prepareWithGit(root, ['add', '--all']);
  yield* writeTree(root, extras.untracked ?? {});

  return root;
});
