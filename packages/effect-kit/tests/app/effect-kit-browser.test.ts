import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Order, Path, Schema, Struct } from 'effect';

/**
 * The exports of the package's entry that run a child process, which only Node can: the browser entry leaves them out.
 */
const NODE_ONLY_EXPORTS = ['ProcessSignalled', 'runProcess'];

/**
 * The package's manifest, two folders above this file's folder.
 */
const MANIFEST = ['..', '..', 'package.json'];

/**
 * The part of the manifest that maps the package's entry for each environment.
 */
const ManifestSchema = Schema.fromJsonString(
  Schema.Struct({
    exports: Schema.Struct({
      '.': Schema.Struct({
        browser: Schema.String,
        default: Schema.String,
      }),
    }),
  }),
);

/**
 * The names an entry of the package exports, in alphabetical order, as a module that imports it reads them.
 */
const exportNames = Effect.fnUntraced(function* <Entry extends object>(load: () => Promise<Entry>) {
  const entry = yield* Effect.promise(load);
  const names: readonly string[] = Struct.keys(entry);

  return Array.sort(names, Order.String);
});

layer(NodeServices.layer)('The browser entry', (it) => {
  it.effect('exports everything the package’s entry exports but what runs a child process', () => {
    return Effect.gen(function* () {
      const full = yield* exportNames(() => {
        return import('#src/app/effect-kit.ts');
      });

      const browser = yield* exportNames(() => {
        return import('#src/app/effect-kit-browser.ts');
      });

      assert.includeMembers(full, NODE_ONLY_EXPORTS);
      assert.deepStrictEqual(browser, Array.difference(full, NODE_ONLY_EXPORTS));
    });
  });

  it.effect('is what a browser build resolves the package to, while every other build resolves the full entry', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const manifest = yield* Effect.flatMap(fileSystem.readFileString(path.join(import.meta.dirname, ...MANIFEST)), Schema.decodeEffect(ManifestSchema));

      assert.deepStrictEqual(manifest.exports['.'], {
        browser: './src/app/effect-kit-browser.ts',
        default: './src/app/effect-kit.ts',
      });
    });
  });
});
