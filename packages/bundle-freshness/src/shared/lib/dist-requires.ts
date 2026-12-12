import { Array, Effect, FileSystem, Path, pipe, Result, String } from 'effect';

/**
 * A CommonJS `require` of a package as `vp pack` writes it into a bundle (`__require("x")`, or `require("x")` where a
 * file keeps the call), which `deps.onlyImport` of the kit's `vite.config.ts` does not see: it checks the `import`
 * declarations of the build, and a bundled CommonJS module reaches its dependency through `require`.
 */
const REQUIRE_CALL = /\b(?:__)?require\(\s*["']([^"'./][^"']*)["']\s*\)/gu;

/**
 * The package a specifier names: its first segment, or its first two when it is scoped.
 */
const packageOf = (specifier: string) => {
  const segments = pipe(specifier, String.split('/'), Array.take(String.startsWith(specifier, '@') ? 2 : 1));

  return Array.join(segments, '/');
};

/**
 * The packages one file `require`s, Node's builtins (`node:` specifiers) left out, each once.
 */
export const requiredPackages = (text: string) => {
  return pipe(
    text,
    String.matchAll(REQUIRE_CALL),
    Array.fromIterable,
    Array.filterMap((match) => {
      const specifier = match[1] ?? '';

      if (String.startsWith(specifier, 'node:')) {
        return Result.failVoid;
      }

      return Result.succeed(packageOf(specifier));
    }),
    Array.dedupe,
  );
};

/**
 * The packages the modules of a build (its `.mjs` files, under `dist`) `require`, Node's builtins left out, each once:
 * the check a kit's bundle test makes beside `deps.onlyImport`, which fails the build on an `import` of a package that
 * is not a dependency but lets a `require` of one pass.
 */
export const distRequires = Effect.fn('distRequires')(function* (dist: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.readDirectory(dist, {
    recursive: true,
  });

  const required = yield* Effect.forEach(
    Array.filter(files, String.endsWith('.mjs')),
    (file) => {
      return Effect.map(fileSystem.readFileString(path.join(dist, file)), requiredPackages);
    },
    {
      concurrency: 1,
    },
  );

  return Array.dedupe(Array.flatten(required));
});
