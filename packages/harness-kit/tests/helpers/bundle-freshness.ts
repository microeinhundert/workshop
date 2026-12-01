import { NodeServices } from '@effect/platform-node';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Struct } from 'effect';
import type { TestProject } from 'vitest/node';

/**
 * The bundle's entry, relative to the package, which the bundled-bin tests run.
 */
const BUNDLE_ENTRY = 'dist/cli.mjs';

/**
 * What `npm run build` bundles, relative to the package: the package's sources, those of the workspace packages it
 * bundles, the configuration of the build and the compile hints it applies to the bundle.
 */
export const BUNDLED_SOURCES = ['src', '../effect-kit/src', '../shell-syntax/src', 'tooling/compile-hints', 'vite.config.ts', 'package.json'];

/**
 * What a run of the bundled bin does with a bundle that is missing or older than its sources: stop, and say to build.
 */
const BUILD_ADVICE = 'and the bundled-bin tests run the bundle, so run `npm run build` in packages/harness-kit first (turbo builds it before the tests).';

/**
 * A file and when it last changed.
 */
interface Changed {
  readonly file: string;
  readonly mtime: Date;
}

/**
 * The files below a source, relative to the package, or the source itself when it is a file.
 */
const sourceFiles = Effect.fn('sourceFiles')(function* (root: string, source: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.stat(path.join(root, source));

  if (info.type !== 'Directory') {
    return [source];
  }

  const files = yield* fileSystem.readDirectory(path.join(root, source), {
    recursive: true,
  });

  return Array.map(files, (file) => {
    return path.join(source, file);
  });
});

/**
 * When a file last changed, or nothing for a folder.
 */
const changedFile = Effect.fn('changedFile')(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.stat(path.join(root, file));

  return pipe(
    info.mtime,
    Option.filter(() => {
      return info.type === 'File';
    }),
    Option.map((mtime): Changed => {
      return {
        file,
        mtime,
      };
    }),
  );
});

/**
 * The files below a source, the source itself when it is a file, each with when it last changed.
 */
const changedFiles = Effect.fn('changedFiles')(function* (root: string, source: string) {
  const files = yield* sourceFiles(root, source);

  const changed = yield* Effect.forEach(
    files,
    (file) => {
      return changedFile(root, file);
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(changed);
});

/**
 * What the file system says of the bundle's entry, or nothing when there is none; any other failure to read it fails.
 */
const bundleInfo = Effect.fn('bundleInfo')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.stat(path.join(root, BUNDLE_ENTRY)).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
  );
});

/**
 * What is wrong with the bundle of the package at `root` for the bundled-bin tests, given what it bundles: nothing, or
 * that it is not built or older than a source it bundles (the first one found), with what to do about it; a bundle it
 * cannot read fails.
 */
export const bundleProblem = Effect.fn('bundleProblem')(function* (root: string, sources: readonly string[]) {
  const bundle = yield* bundleInfo(root);

  const changed = yield* Effect.forEach(
    sources,
    (source) => {
      return changedFiles(root, source);
    },
    {
      concurrency: 1,
    },
  );

  return Option.match(Option.flatMap(bundle, Struct.get('mtime')), {
    onNone: () => {
      return Option.some(`${BUNDLE_ENTRY} is not built, ${BUILD_ADVICE}`);
    },
    onSome: (built) => {
      return pipe(
        Array.flatten(changed),
        Array.findFirst(({ mtime }) => {
          return mtime > built;
        }),
        Option.map(({ file }) => {
          return `dist is older than src, run build: ${BUNDLE_ENTRY} predates ${file}, ${BUILD_ADVICE}`;
        }),
      );
    },
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it hands the tests
 * what is wrong with the bundle, if anything (`staleBundle`, empty when nothing is), so that a bundled-bin test run by
 * the package's own `test` script, which builds nothing, stops on a bundle older than its sources
 * (`tests/helpers/bundled-bin.ts`) instead of failing like a regression of the code.
 */
export const setup = (project: TestProject) => {
  const handed = bundleProblem(project.config.root, BUNDLED_SOURCES).pipe(
    Effect.map(Option.getOrElse(Function.constant(''))),
    Effect.tap((problem) => {
      return Effect.sync(() => {
        project.provide('staleBundle', problem);
      });
    }),
    Effect.asVoid,
  );

  return Effect.runPromise(handed.pipe(Effect.provide(NodeServices.layer)));
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly staleBundle: string;
  }
}
