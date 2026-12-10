import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Path, pipe, type PlatformError, Predicate, String } from 'effect';

import protectedPathsFile from '#data/protected-paths.json' with { type: 'json' };
import { decodeProtectedPaths } from '#src/features/owner-approval/model/protected-paths.ts';

/**
 * The module of the owner-approval command, relative to the package: it and what it imports, transitively, decide the
 * approval.
 */
const ROOTS = ['src/app/cli/owner-approval-command.ts'];

/**
 * The modules that wire the command into the command line, where dropping it would disable the check: they are
 * protected too, but what they import besides it is not followed.
 */
const WIRING = ['src/app/cli.ts', 'src/app/cli/agent-kit-command.ts'];

/**
 * An import of a module of this package: its `#src/…` or `#data/…` specifier, as the package's `imports` map writes it.
 */
const PACKAGE_IMPORT = /from '#(?<place>src|data)\/(?<module>[^']+)'/gu;

/**
 * The modules of the package that a module imports, relative to the package.
 */
const importsOf = Effect.fnUntraced(function* (folder: string, module: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(`${folder}/${module}`);

  return pipe(
    Array.fromIterable(String.matchAll(text, PACKAGE_IMPORT)),
    Array.flatMap((match) => {
      const { module: imported, place } = match.groups ?? {};

      return Option.all([Option.fromUndefinedOr(place), Option.fromUndefinedOr(imported)]).pipe(
        Option.map(([where, name]) => {
          return `${where}/${name}`;
        }),
        Option.toArray,
      );
    }),
  );
});

/**
 * Every module reachable from the pending ones, those seen already included; a data file is not followed.
 */
const reachable = Effect.fnUntraced(function* (folder: string, seen: readonly string[], pending: readonly string[]): Effect.fn.Return<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem> {
  const [next, ...rest] = pending;

  if (Predicate.isUndefined(next)) {
    return seen;
  }

  if (Array.contains(seen, next) || String.startsWith(next, 'data/')) {
    return yield* reachable(folder, seen, rest);
  }

  const imports = yield* importsOf(folder, next);

  return yield* reachable(folder, [...seen, next], [...rest, ...imports]);
});

layer(NodeServices.layer)('The protected paths', (it) => {
  it.effect('cover the modules the owner-approval command imports, transitively, so weakening the check needs the owner', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* workspaceRoot(import.meta.dirname);
      const packageFolder = path.join(import.meta.dirname, '..', '..');
      const inRepository = path.relative(root, packageFolder);
      const protectedPaths = yield* decodeProtectedPaths(protectedPathsFile);
      const decisive = yield* reachable(packageFolder, [], ROOTS);
      const isProtected = matchesAnyGlob(protectedPaths.paths);

      const unprotected = Array.filter([...WIRING, ...decisive], (module) => {
        return !isProtected(path.join(inRepository, module));
      });

      assert.isAbove(decisive.length, ROOTS.length);
      assert.deepStrictEqual(unprotected, []);
    });
  });
});
