import { NodeServices } from '@effect/platform-node';
import { expect, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { mirroredSources } from '#tooling/test-layout.ts';

/**
 * Project-relative paths of every test file below `tests/`.
 */
const testFiles = Effect.fn('testFiles')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectory(path.resolve(root, 'tests'), { recursive: true });

  return Array.filter(
    Array.map(entries, (entry) => {
      return `tests/${entry}`;
    }),
    (file) => {
      return Option.isSome(mirroredSources(file));
    },
  );
});

/**
 * Whether one of the source files a test file mirrors exists.
 */
const mirrorsSource = Effect.fn('mirrorsSource')(function* (root: string, testFile: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const candidates = Option.getOrElse(mirroredSources(testFile), Array.empty<string>);

  const existing = yield* Effect.forEach(
    candidates,
    (candidate) => {
      return fileSystem.exists(path.resolve(root, candidate));
    },
    { concurrency: 'unbounded' },
  );

  return Array.some(existing, Boolean);
});

/**
 * Whether a test file has no source module at its mirrored path.
 */
const isUnmirrored = (root: string) => {
  return (testFile: string) => {
    return Effect.map(mirrorsSource(root, testFile), (mirrored) => {
      return !mirrored;
    });
  };
};

/**
 * Every test file of the project together with the test files that mirror no source module.
 */
const testLayout = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* path.fromFileUrl(new URL('../..', import.meta.url));
  const files = yield* testFiles(root);
  const unmirrored = yield* Effect.filter(files, isUnmirrored(root), { concurrency: 'unbounded' });

  return { files, unmirrored };
});

layer(NodeServices.layer)('Test layout', (it) => {
  it.effect.each([
    { sources: ['src/shared/model/identifiers.ts', 'src/shared/model/identifiers.tsx'], testFile: 'tests/shared/model/identifiers.test.ts' },
    { sources: ['src/app/http/studio-router.ts', 'src/app/http/studio-router.tsx'], testFile: 'tests/app/http/studio-router.routing.test.ts' },
    { sources: ['src/features/results/ui/result.ts', 'src/features/results/ui/result.tsx'], testFile: 'tests/features/results/ui/result.test.tsx' },
    { sources: ['tooling/lint/rules/no-mutation.ts'], testFile: 'tests/tooling/lint/rules/no-mutation.test.ts' },
    { sources: ['tooling/architecture.ts'], testFile: 'tests/tooling/architecture.test.ts' },
  ])('maps $testFile to the module it tests', ({ sources, testFile }) => {
    return Effect.sync(() => {
      expect(mirroredSources(testFile)).toStrictEqual(Option.some(sources));
    });
  });

  it.effect.each(['tests/helpers/studio-fixture.ts', 'tests/app/http/routing.spec.ts', 'src/app/worker.test.ts'])('ignores %s, which is not a test file', (file) => {
    return Effect.sync(() => {
      expect(mirroredSources(file)).toStrictEqual(Option.none());
    });
  });

  it.effect('places every test file at the mirrored path of the module it tests', () => {
    return Effect.gen(function* () {
      const { files, unmirrored } = yield* testLayout;

      expect(files).not.toHaveLength(0);

      expect(unmirrored).toStrictEqual([]);
    });
  });
});
