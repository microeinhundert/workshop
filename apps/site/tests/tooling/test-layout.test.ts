import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, Option, Path, pipe, Predicate, String } from 'effect';
import { Url } from 'effect/http';

import { definesComponent, mirroredSources } from '#tooling/test-layout.ts';

/**
 * The projects whose tests mirror their sources, relative to the Site: the Site itself and the workspace packages that
 * follow its code rules.
 */
const PROJECTS: readonly string[] = [
  '.',
  '../../packages/architecture-lint',
  '../../packages/claude-hooks',
  '../../packages/oxlint-config',
  '../../packages/plugin-cli',
  '../../packages/sites-checkout',
  '../../packages/sites-vite-plugin',
  '../../packages/ui',
  '../../packages/vite-plugins',
];

/**
 * Project-relative paths of every test file below a project's `tests/`.
 */
const testFiles = Effect.fn('testFiles')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(path.resolve(root, 'tests'), {
    recursive: true,
  });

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
    {
      concurrency: 'unbounded',
    },
  );

  return Array.some(existing, Predicate.isTruthy);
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

/**
 * The projects that define Effect UI components, relative to the Site.
 */
const COMPONENT_PROJECTS: readonly string[] = ['.', '../../packages/ui'];

/**
 * Project-relative paths of the modules below a project's `src/` that define an Effect UI component.
 */
const componentModules = Effect.fn('componentModules')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(path.resolve(root, 'src'), {
    recursive: true,
  });

  const modules = Array.filter(
    Array.map(entries, (entry) => {
      return `src/${entry}`;
    }),
    (file) => {
      return pipe(file, String.endsWith('.ts')) && !pipe(file, String.endsWith('.d.ts'));
    },
  );

  return yield* Effect.filter(
    modules,
    (module) => {
      return Effect.map(fileSystem.readFileString(path.resolve(root, module)), definesComponent);
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * The component modules of one project that no test file mirrors, named by their path relative to the Site.
 */
const untestedComponents = Effect.fn('untestedComponents')(function* (site: string, project: string) {
  const path = yield* Path.Path;
  const root = path.resolve(site, project);
  const components = yield* componentModules(root);
  const files = yield* testFiles(root);

  const tested = Array.flatMap(files, (file) => {
    return Option.getOrElse(mirroredSources(file), Array.empty<string>);
  });

  return Array.map(Array.difference(components, tested), (module) => {
    return path.join(project, module);
  });
});

layer(NodeServices.layer)('Test layout', (it) => {
  it.each([
    {
      sources: ['src/shared/model/identifiers.ts'],
      testFile: 'tests/shared/model/identifiers.test.ts',
    },
    {
      sources: ['src/app/http/studio-router.ts'],
      testFile: 'tests/app/http/studio-router.routing.test.ts',
    },
    {
      sources: ['src/features/results/ui/result-details/result-details.ts'],
      testFile: 'tests/features/results/ui/result-details/result-details.scene.test.ts',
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
  ])('ignores $file, which is not a test file', ({ file }) => {
    const mirrored = mirroredSources(file);

    assertNone(mirrored);
  });

  it.each([
    {
      expected: true,
      source: "export const Card = Html.component({ name: 'Card' }).make({ view });",
    },
    {
      expected: false,
      source: 'export const CardTop = (h) => { return h.div; };',
    },
  ])('tells whether a module defines a component: $expected', ({ expected, source }) => {
    assert.strictEqual(definesComponent(source), expected);
  });

  it.effect('gives every Effect UI component of the Site and the UI kit a test at its mirrored path', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const url = yield* Effect.fromResult(Url.fromString('../..', import.meta.url));
      const site = yield* path.fromFileUrl(url);

      const untested = yield* Effect.forEach(
        COMPONENT_PROJECTS,
        (project) => {
          return untestedComponents(site, project);
        },
        {
          concurrency: 'unbounded',
        },
      );

      assert.deepStrictEqual(Array.flatten(untested), []);
    });
  });

  it.effect('places every test file of the Site and its packages at the mirrored path of the module it tests', () => {
    return Effect.gen(function* () {
      const { files, unmirrored } = yield* testLayout;

      assert.isNotEmpty(files);
      assert.deepStrictEqual(unmirrored, []);
    });
  });
});
