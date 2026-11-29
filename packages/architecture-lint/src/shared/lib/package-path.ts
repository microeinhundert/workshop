import { Array, Effect, Option, Path, pipe } from 'effect';

import type { Architecture } from '../model/architecture.ts';
import { classifySource } from './dependency-violation.ts';

/**
 * Effect's platform-neutral POSIX path implementation, resolved once for the synchronous rule callbacks.
 */
const PATHS = Effect.runSync(Effect.provide(Path.Path, Path.layer));

/**
 * The directories above a path, nearest first, up to the root of the path (`/` or `.`).
 */
const ancestorDirectories = (path: string): readonly string[] => {
  const parent = PATHS.dirname(path);

  if (parent === path) {
    return [];
  }

  return [parent, ...ancestorDirectories(parent)];
};

/**
 * The path of a file relative to the root of its package: the nearest directory above it from which the architecture
 * classifies the file (`src/shared/rpc/contract.ts` for `/repo/apps/site/src/shared/rpc/contract.ts`), so a linter
 * started anywhere, an editor at the repository root included, reads the same path. A file the architecture
 * classifies from no directory keeps its path relative to the directory the linter runs in.
 */
export const packagePath = <Role extends string>(architecture: Architecture<Role>, filename: string, cwd: string): string => {
  return pipe(
    ancestorDirectories(filename),
    Array.map((directory) => {
      return PATHS.relative(directory, filename);
    }),
    Array.findFirst((path) => {
      return Option.isSome(classifySource(architecture, path));
    }),
    Option.getOrElse(() => {
      return PATHS.relative(cwd, filename);
    }),
  );
};
