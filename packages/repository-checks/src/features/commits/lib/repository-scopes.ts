import { folderEntries } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Order, Path, pipe, Result, String } from 'effect';

/**
 * The scopes no folder stands for: `harness` for the agent instructions, skills, hooks and tooling, and `release` for
 * the release pull requests.
 */
const FIXED_SCOPES: readonly string[] = ['harness', 'release'];

/**
 * A folder whose own folders are a scope each, and the file that tells such a folder from what a checkout keeps of a
 * removed one: the files git ignores.
 */
interface ScopeFolder {
  readonly folder: string;
  readonly mark: string;
}

/**
 * The folders whose own folders are a scope each: the projects, known by their agent instructions since a project is no
 * workspace, then the shared apps and the shared packages, known by their manifest.
 */
const SCOPE_FOLDERS: readonly ScopeFolder[] = [
  {
    folder: 'projects',
    mark: 'AGENTS.md',
  },
  {
    folder: 'apps',
    mark: 'package.json',
  },
  {
    folder: 'packages',
    mark: 'package.json',
  },
];

/**
 * Whether an entry is listed by its name: a hidden folder is a tool's, not a project's or a package's.
 */
const isVisible = (name: string) => {
  return !pipe(name, String.startsWith('.'));
};

/**
 * The names of the folders in a folder, in alphabetical order, none where it is not there.
 */
const folderNames = Effect.fnUntraced(function* (folder: string) {
  const entries = yield* folderEntries(folder, isVisible).pipe(Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeed(Array.empty<FileSystem.DirectoryEntry>()))));

  return pipe(
    entries,
    Array.filterMap(({ name, type }) => {
      if (type !== 'Directory') {
        return Result.failVoid;
      }

      return Result.succeed(name);
    }),
    Array.sort(Order.String),
  );
});

/**
 * The names of the folders in a scope folder below a root that hold its mark.
 */
const markedNames = Effect.fnUntraced(function* (root: string, { folder, mark }: ScopeFolder) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = path.join(root, folder);
  const names = yield* folderNames(parent);

  return yield* Effect.filter(
    names,
    (name) => {
      return fileSystem.exists(path.join(parent, name, mark));
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * The scopes a commit in the repository at a root may name, each once: the fixed ones, then each project, shared app
 * and shared package, read from the folders, so that a new one is a scope at once.
 */
export const repositoryScopes = Effect.fn('repositoryScopes')(function* (root: string) {
  const named = yield* Effect.forEach(
    SCOPE_FOLDERS,
    (scopeFolder) => {
      return markedNames(root, scopeFolder);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.dedupe([...FIXED_SCOPES, ...Array.flatten(named)]);
});
