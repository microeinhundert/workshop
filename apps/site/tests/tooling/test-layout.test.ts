import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, Option, Path } from 'effect';
import { Url } from 'effect/http';

import { mirroredSources } from '#tooling/test-layout.ts';

/**
 * The projects whose tests mirror their sources, relative to the Site: the Site itself and the workspace packages that
 * follow its code rules.
 */
const PROJECTS: readonly string[] = ['.', '../../packages/architecture-lint', '../../packages/claude-hooks', '../../packages/oxlint-config', '../../packages/plugin-cli', '../../packages/sites-checkout', '../../packages/sites-vite-plugin', '../../packages/ui'];

/**
 * Project-relative paths of every file below one directory of a project, none when the project has no such directory.
 */
const directoryFiles = Effect.fn('directoryFiles')(function* (root: string, directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const absolute = path.resolve(root, directory);

  if (!(yield* fileSystem.exists(absolute))) {
    return [];
  }

  const entries = yield* fileSystem.readDirectory(absolute, {
    recursive: true,
  });

  return Array.map(entries, (entry) => {
    return `${directory}/${entry}`;
  });
});

/**
 * Project-relative paths of every test file of a project: below its `tests/`, or colocated in its `src/`.
 */
const testFiles = Effect.fn('testFiles')(function* (root: string) {
  const tests = yield* directoryFiles(root, 'tests');
  const sources = yield* directoryFiles(root, 'src');

  return Array.filter(Array.appendAll(tests, sources), (file) => {
    return Option.isSome(mirroredSources(file));
  });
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
    {
      concurrency: 'unbounded',
    },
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
 * The test files of one project together with those that mirror no source module, both named by their path relative
 * to the Site.
 */
const projectLayout = Effect.fn('projectLayout')(function* (site: string, project: string) {
  const path = yield* Path.Path;
  const root = path.resolve(site, project);
  const files = yield* testFiles(root);

  const unmirrored = yield* Effect.filter(files, isUnmirrored(root), {
    concurrency: 'unbounded',
  });

  /**
   * Names a project-relative path by its path relative to the Site.
   */
  const fromSite = (file: string) => {
    return path.join(project, file);
  };

  return {
    files: Array.map(files, fromSite),
    unmirrored: Array.map(unmirrored, fromSite),
  };
});

/**
 * Every test file of every project together with the test files that mirror no source module.
 */
const testLayout = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString('../..', import.meta.url));
  const site = yield* path.fromFileUrl(url);

  const layouts = yield* Effect.forEach(
    PROJECTS,
    (project) => {
      return projectLayout(site, project);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return {
    files: Array.flatMap(layouts, (layout) => {
      return layout.files;
    }),
    unmirrored: Array.flatMap(layouts, (layout) => {
      return layout.unmirrored;
    }),
  };
});

layer(NodeServices.layer)('Test layout', (it) => {
  it.each([
    {
      sources: ['src/shared/model/identifiers.ts', 'src/shared/model/identifiers.tsx'],
      testFile: 'tests/shared/model/identifiers.test.ts',
    },
    {
      sources: ['src/app/http/studio-router.ts', 'src/app/http/studio-router.tsx'],
      testFile: 'tests/app/http/studio-router.routing.test.ts',
    },
    {
      sources: ['src/features/results/ui/result.ts', 'src/features/results/ui/result.tsx'],
      testFile: 'tests/features/results/ui/result.test.tsx',
    },
    {
      sources: ['tooling/lint/rules/no-mutation.ts'],
      testFile: 'tests/tooling/lint/rules/no-mutation.test.ts',
    },
    {
      sources: ['tooling/architecture.ts'],
      testFile: 'tests/tooling/architecture.test.ts',
    },
    {
      sources: ['scripts/database/operator-endpoints.ts'],
      testFile: 'tests/scripts/database/operator-endpoints.test.ts',
    },
    {
      sources: ['src/primitives/spinner/spinner.ts'],
      testFile: 'src/primitives/spinner/spinner.test.ts',
    },
  ])('maps $testFile to the module it tests', ({ sources, testFile }) => {
    const mirrored = mirroredSources(testFile);

    assertSome(mirrored, sources);
  });

  it.each([
    {
      file: 'tests/helpers/studio-fixture.ts',
    },
    {
      file: 'tests/app/http/routing.spec.ts',
    },
    {
      file: 'src/app/worker.test.ts',
    },
    {
      file: 'src/primitives/spinner/spinner.loading.test.ts',
    },
  ])('ignores $file, which is not a test file', ({ file }) => {
    const mirrored = mirroredSources(file);

    assertNone(mirrored);
  });

  it.effect('places every test file of the Site and its packages at the mirrored path of the module it tests', () => {
    return Effect.gen(function* () {
      const { files, unmirrored } = yield* testLayout;

      assert.isNotEmpty(files);
      assert.deepStrictEqual(unmirrored, []);
    });
  });
});
