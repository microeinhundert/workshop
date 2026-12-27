import { folderEntries } from '@microeinhundert/effect-kit';
import { Array, Effect, type FileSystem, Function, Order, Path, pipe, Result, String } from 'effect';

/**
 * The scopes no folder stands for: `harness` for the agent instructions, skills, hooks and tooling, and `release` for
 * the release pull requests.
 */
const FIXED_SCOPES: readonly string[] = ['harness', 'release'];

/**
 * The folders whose own folders are a scope each: the projects, the shared apps and the shared packages.
 */
const SCOPE_FOLDERS: readonly string[] = ['projects', 'apps', 'packages'];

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
 * The scopes a commit in the repository at a root may name: the fixed ones, then each project, shared app and shared
 * package, read from the folders, so that a new one is a scope at once.
 */
export const repositoryScopes = Effect.fn('repositoryScopes')(function* (root: string) {
  const path = yield* Path.Path;

  const named = yield* Effect.forEach(
    SCOPE_FOLDERS,
    (folder) => {
      return folderNames(path.join(root, folder));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return [...FIXED_SCOPES, ...Array.flatten(named)];
});
