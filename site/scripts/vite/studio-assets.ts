import { Array, Effect, Record, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';
import type { Plugin, ViteDevServer } from 'vite-plus';

import { bundleBrowserEntries } from '#scripts/vite/browser-bundle.ts';
import { entryCode, hashFiles, servedFiles, stylesheetName } from '#scripts/vite/bundle-output.ts';

/**
 * Virtual module id through which the Worker imports its compiled browser assets.
 */
const STUDIO_ASSETS_MODULE = 'studio:assets';

/**
 * Vite-internal id of the virtual module; the `\0` prefix keeps other plugins from treating it as a file.
 */
const RESOLVED_STUDIO_ASSETS_MODULE = `\0${STUDIO_ASSETS_MODULE}`;

/**
 * Encodes one value as a JSON literal, which is also valid JavaScript source.
 */
const encodeText = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

/**
 * Encodes named file contents as a JSON object literal.
 */
const encodeFiles = Schema.encodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)));

/**
 * Compiles the browser entries and renders them as the JavaScript source of the `studio:assets` module.
 */
const compileStudioAssets = Effect.fn('compileStudioAssets')(function* (root: string) {
  const files = yield* bundleBrowserEntries(root);
  const version = yield* hashFiles(files);

  const [assetVersion, browserBoot, browserFiles, browserScript, stylesheet] = yield* Effect.all(
    [encodeText(version), encodeText(entryCode(files, 'boot')), encodeFiles(servedFiles(files)), encodeText(entryCode(files, 'studio')), encodeText(stylesheetName(files))],
    { concurrency: 'unbounded' },
  );

  return Array.join(
    [
      `export const assetVersion = ${assetVersion};`,
      `export const browserBoot = ${browserBoot};`,
      `export const browserFiles = ${browserFiles};`,
      `export const browserScript = ${browserScript};`,
      `export const stylesheet = ${stylesheet};`,
    ],
    '\n',
  );
});

/**
 * Reloads the virtual module in every environment that loaded it, so its next import recompiles the browser bundle.
 */
const reloadStudioAssets = (server: ViteDevServer) => {
  for (const environment of Record.values(server.environments)) {
    const module = environment.moduleGraph.getModuleById(RESOLVED_STUDIO_ASSETS_MODULE);

    if (module !== undefined) {
      void environment.reloadModule(module);
    }
  }
};

/**
 * Serves the compiled browser bundle and its stylesheet to the Worker as the virtual `studio:assets` module.
 * The Worker embeds them, so the deployment is the single `dist/server/index.js` module. In development,
 * any source edit reloads the module, which recompiles the bundle on its next import.
 */
export const studioAssets = (): Plugin => {
  let root = '';

  return {
    configResolved: (config) => {
      root = config.root;
    },
    configureServer: (server) => {
      server.watcher.on('change', (file) => {
        if (String.startsWith(`${root}/src/`)(file)) {
          reloadStudioAssets(server);
        }
      });
    },
    load: (id): null | Promise<string> => {
      if (id !== RESOLVED_STUDIO_ASSETS_MODULE) {
        return null;
      }

      return Effect.runPromise(compileStudioAssets(root).pipe(Effect.provide(Digest.layerWebCrypto)));
    },
    name: 'studio-assets',
    resolveId: (id) => {
      if (id !== STUDIO_ASSETS_MODULE) {
        return null;
      }

      return RESOLVED_STUDIO_ASSETS_MODULE;
    },
  };
};
