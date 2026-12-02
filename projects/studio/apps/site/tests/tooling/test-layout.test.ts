import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { mirroredSources } from '@microeinhundert/oxlint-config/mirrored-sources';
import { Array, Effect, FileSystem, Filter, Option, Path, pipe, String } from 'effect';
import { Url } from 'effect/http';

import { definesComponent } from '#tooling/test-layout.ts';

/**
 * Project-relative paths of every test file below a project's `tests/`.
 */
const testFiles = Effect.fn('testFiles')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(path.resolve(root, 'tests'), {
    recursive: true,
  });

  return Array.filterMap(entries, (entry) => {
    return pipe(
      `tests/${entry}`,
      Filter.fromPredicate((file) => {
        return Option.isSome(mirroredSources(file));
      }),
    );
  });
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

  const modules = Array.filterMap(entries, (entry) => {
    return pipe(
      `src/${entry}`,
      Filter.fromPredicate((file) => {
        return pipe(file, String.endsWith('.ts')) && !pipe(file, String.endsWith('.d.ts'));
      }),
    );
  });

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
});
