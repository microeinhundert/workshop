import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Order, Path, Predicate, String, Struct } from 'effect';

import { filesBelow } from '#src/shared/lib/folder-walk.ts';

/**
 * The line of a module (`// @node-only: <why>`) that says that what it exports runs only on Node (a child process): the
 * browser entry leaves out every export of such a module. `carriesMarker` of `@microeinhundert/workspaces` reads the
 * same marker for other packages; that package is built on this one, so this suite reads the line itself, as that
 * function does: on any line of the module, from its start, and not as the start of a longer name.
 */
const NODE_ONLY_LINE = /^\/\/ @node-only(?![\w-])/mu;

/**
 * The package's source folder.
 */
const SOURCE = Effect.map(Path.Path, (path) => {
  return path.join(import.meta.dirname, '..', '..', 'src');
});

/**
 * The modules of the package that carry {@link NODE_ONLY_LINE}, by path from its source folder.
 */
const nodeOnlyModules = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = yield* SOURCE;
  const files = yield* filesBelow(source);

  return yield* Effect.filter(
    files,
    (file) => {
      return Effect.map(fileSystem.readFileString(path.join(source, file)), (text) => {
        return NODE_ONLY_LINE.test(text);
      });
    },
    {
      concurrency: 8,
    },
  );
});

/**
 * A line of the package's entry that exports runtime names from a module: the names and the module's path in `src/`.
 */
const ENTRY_EXPORT = /^export \{ (?<names>[^}]*) \} from '#src\/(?<module>.+)';$/gmu;

/**
 * The runtime names the package's entry exports from the modules marked {@link NODE_ONLY_LINE}, which the browser
 * entry leaves out; a name is read from the entry's source, so a new Node-only export is marked in its module and
 * nowhere else.
 */
const nodeOnlyNames = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = yield* SOURCE;
  const entry = yield* fileSystem.readFileString(path.join(source, 'app', 'effect-kit.ts'));
  const modules = yield* nodeOnlyModules;
  const exported = Array.fromIterable(String.matchAll(entry, ENTRY_EXPORT));

  return Array.flatMap(exported, ({ groups }) => {
    if (Predicate.isUndefined(groups?.module) || Predicate.isUndefined(groups.names)) {
      return assert.fail('a line of src/app/effect-kit.ts matched the export pattern without its names and module');
    }

    if (!Array.contains(modules, groups.module)) {
      return [];
    }

    return Array.filter(String.split(groups.names, ', '), (name) => {
      return !String.startsWith(name, 'type ');
    });
  });
});

/**
 * The names an entry of the package exports, in alphabetical order, as a module that imports it reads them.
 */
const exportNames = Effect.fnUntraced(function* <Entry extends object>(load: () => Promise<Entry>) {
  const entry = yield* Effect.promise(load);
  const names: readonly string[] = Struct.keys(entry);

  return Array.sort(names, Order.String);
});

layer(NodeServices.layer)('The browser entry', (it) => {
  it.each([
    {
      isMarked: true,
      place: 'on its first line',
      text: '// @node-only: it spawns a process.\nexport {};\n',
    },
    {
      isMarked: true,
      place: 'below a comment',
      text: '/**\n * Runs a process.\n */\n// @node-only: it spawns a process.\nexport {};\n',
    },
    {
      isMarked: false,
      place: 'inside a line',
      text: 'const marker = "// @node-only: ";\n',
    },
    {
      isMarked: false,
      place: 'as the start of a longer name',
      text: '// @node-only-ish: it is another marker.\n',
    },
  ])('reads the marker $place as the workspaces package does: $isMarked', ({ isMarked, text }) => {
    assert.strictEqual(NODE_ONLY_LINE.test(text), isMarked);
  });

  it.effect('exports everything the package’s entry exports but what a module marked node-only exports', () => {
    return Effect.gen(function* () {
      const full = yield* exportNames(() => {
        return import('#src/app/effect-kit.ts');
      });

      const browser = yield* exportNames(() => {
        return import('#src/app/effect-kit-browser.ts');
      });

      const nodeOnly = yield* nodeOnlyNames;

      assert.isNotEmpty(nodeOnly);
      assert.includeMembers(full, nodeOnly);
      assert.deepStrictEqual(
        browser,
        Array.difference(full, nodeOnly),
        'The browser entry exports what the package’s entry exports, less the exports of every module that starts with the line `// @node-only: <why>`. A module whose exports run only in Node.js starts with that line, and the browser entry leaves its exports out.',
      );
    });
  });
});
