import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { markedFiles } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Order, Path, Predicate, String, Struct } from 'effect';

/**
 * The marker a module carries (a line that starts `// @node-only`) when what it exports runs only on Node (a child
 * process): the browser entry leaves out every export of such a module.
 */
const NODE_ONLY_MARKER = 'node-only';

/**
 * A line of the package's entry that exports runtime names from a module: the names and the module's path in `src/`.
 */
const ENTRY_EXPORT = /^export \{ (?<names>[^}]*) \} from '#src\/(?<module>.+)';$/gmu;

/**
 * The runtime names the package's entry exports from the modules marked {@link NODE_ONLY_MARKER}, which the browser
 * entry leaves out; a name is read from the entry's source, so a new Node-only export is marked in its module and
 * nowhere else.
 */
const nodeOnlyNames = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', 'src', 'app', 'effect-kit.ts'));

  const nodeOnlyModules = yield* markedFiles({
    folder: path.join(import.meta.dirname, '..', '..', 'src'),
    marker: NODE_ONLY_MARKER,
  });

  const exported = Array.fromIterable(String.matchAll(source, ENTRY_EXPORT));

  return Array.flatMap(exported, ({ groups }) => {
    if (Predicate.isUndefined(groups?.module) || Predicate.isUndefined(groups.names)) {
      return assert.fail('a line of src/app/effect-kit.ts matched the export pattern without its names and module');
    }

    if (!Array.contains(nodeOnlyModules, groups.module)) {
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
