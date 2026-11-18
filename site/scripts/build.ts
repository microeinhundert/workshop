import { NodeRuntime } from '@effect/platform-node';
import { Effect, FileSystem, Path } from 'effect';
import { build, type Plugin } from 'esbuild';

import { BUILD_SERVICES } from './lib/build-services.ts';
import { type CompiledFrontend, compileFrontend } from './lib/compile-frontend.ts';
import { esbuild } from './lib/esbuild.ts';
import { readLicenses } from './lib/licenses.ts';
import { renderStudioAssetsModule, STUDIO_ASSETS_MODULE } from './lib/studio-assets.ts';

/**
 * Packages bundled into the Worker whose licenses head the bundle.
 */
const BUNDLED_PACKAGES = ['purejsimage', 'effect', 'remix'];

/**
 * Esbuild plugin that serves the compiled browser assets to the Worker bundle as the `studio:assets` module.
 * The frontend is compiled once up front, so every load returns the same rendered module source.
 */
const studioAssets = (frontend: CompiledFrontend): Plugin => {
  return {
    name: 'studio-assets',
    setup: (builder) => {
      // oxlint-disable-next-line eslint/require-unicode-regexp -- esbuild filters use Go regular expressions, which reject the u flag.
      builder.onResolve({ filter: /^studio:assets$/ }, () => {
        return { namespace: 'studio-assets', path: STUDIO_ASSETS_MODULE };
      });
      // oxlint-disable-next-line eslint/require-unicode-regexp -- esbuild filters use Go regular expressions, which reject the u flag.
      builder.onLoad({ filter: /.*/, namespace: 'studio-assets' }, () => {
        return { contents: renderStudioAssetsModule(frontend), loader: 'js' };
      });
    },
  };
};

/**
 * Bundles the Worker with its embedded browser assets into the checked-in `worker/index.js`.
 * The deployed Worker stays unminified so the published artifact remains reviewable.
 */
const bundleWorker = Effect.fn('bundleWorker')(function* (root: string, workerPath: string) {
  const path = yield* Path.Path;
  const frontend = yield* compileFrontend(root);
  const banner = yield* readLicenses(root, BUNDLED_PACKAGES);

  yield* esbuild(async () => {
    return await build({
      banner: { js: banner },
      bundle: true,
      entryPoints: [path.resolve(root, 'src/app/worker.ts')],
      format: 'esm',
      jsx: 'automatic',
      jsxImportSource: 'remix/component',
      minify: false,
      outfile: workerPath,
      platform: 'neutral',
      plugins: [studioAssets(frontend)],
      target: 'es2022',
      tsconfig: path.resolve(root, 'tsconfig.app.json'),
    });
  });
});

/**
 * Assembles the hosting package in `dist/`: the server bundle plus its `.openai` hosting manifest.
 */
const packageHosting = Effect.fn('packageHosting')(function* (root: string, workerPath: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const outputDirectory = path.resolve(root, 'dist');

  yield* fileSystem.makeDirectory(path.resolve(outputDirectory, 'server'), { recursive: true });
  yield* fileSystem.makeDirectory(path.resolve(outputDirectory, '.openai'), { recursive: true });
  yield* fileSystem.copyFile(workerPath, path.resolve(outputDirectory, 'server/index.js'));
  yield* fileSystem.copyFile(path.resolve(root, '.openai/hosting.json'), path.resolve(outputDirectory, '.openai/hosting.json'));
});

/**
 * Builds the Worker bundle, which `worker/index.d.ts` types for the preview server, then packages it for hosting.
 */
const program = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = path.resolve(import.meta.dirname, '..');
  const workerPath = path.resolve(root, 'worker/index.js');

  yield* bundleWorker(root, workerPath);
  yield* packageHosting(root, workerPath);
});

NodeRuntime.runMain(program.pipe(Effect.provide(BUILD_SERVICES)));
