import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, HashSet, Layer, pipe, Predicate, Record, String } from 'effect';
import { Digest } from 'effect/crypto';

import { bundledModules, entryCode, hashFiles, servedFiles, stylesheetName, stylesheetText } from '#src/app/vite/bundle-output.ts';
import { builtBrowserProject } from '#tests/helpers/browser-projects.ts';
import { assetsOf, chunksOf } from '#tests/helpers/bundle-files.ts';

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))('Bundle output', (it) => {
  it.effect('hashes the files into a version of 16 hex digits', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      const version = yield* hashFiles(files);

      assert.match(version, /^[\da-f]{16}$/u);
    });
  });

  it.effect('changes the version when a file changes', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      const whole = yield* hashFiles(files);
      const partial = yield* hashFiles(Array.drop(files, 1));

      assert.notStrictEqual(whole, partial);
    });
  });

  it.effect('hashes a binary asset as the text it decodes to', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      const binary = Array.map(assetsOf(files), (asset) => {
        return {
          ...asset,
          source: new TextEncoder().encode(Predicate.isString(asset.source) ? asset.source : new TextDecoder().decode(asset.source)),
        };
      });

      const text = yield* hashFiles(assetsOf(files));
      const bytes = yield* hashFiles(binary);

      assert.strictEqual(bytes, text);
    });
  });

  it.effect('finds the code of the entry chunk with the given name', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.include(entryCode(files, 'hydrate'), 'shared-');
    });
  });

  it.effect('has no code for an entry the bundle lacks', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.strictEqual(entryCode(assetsOf(files), 'hydrate'), '');
    });
  });

  it.effect('serves the shared chunks and the stylesheet by file name, never an entry', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      const names = Record.keys(servedFiles(files));

      assert.strictEqual(names.length, 2);
      assert.isTrue(
        Array.every(names, (name) => {
          return /^(?:shared|studio)-[\w-]+\.(?:css|js)$/u.test(name);
        }),
      );
    });
  });

  it.effect('names the page stylesheet', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.match(stylesheetName(files), /^studio-[\w-]+\.css$/u);
    });
  });

  it.effect('reads the stylesheet text', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.match(stylesheetText(files), /\.page_[\da-f]{6}/u);
    });
  });

  it.effect('reads no stylesheet text when no entry imports CSS', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.strictEqual(stylesheetText(chunksOf(files)), '');
    });
  });

  it.effect('names no stylesheet when no entry imports CSS', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.strictEqual(stylesheetName(chunksOf(files)), '');
    });
  });

  it.effect('lists every module the chunks were bundled from', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      const modules = bundledModules(files);

      assert.isTrue(
        HashSet.some(modules, (id) => {
          return pipe(id, String.endsWith('greeting.ts'));
        }),
      );
    });
  });

  it.effect('lists no module for a bundle of assets alone', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.strictEqual(HashSet.size(bundledModules(assetsOf(files))), 0);
    });
  });
});
