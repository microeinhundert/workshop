import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess, unindent, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Schema } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * What the child process reports: the folder `enableCompileCache` returned and the folder Node keeps its cache in.
 */
const ReportSchema = Schema.fromJsonString(
  Schema.Struct({
    cache: Schema.String,
    folder: Schema.String,
  }),
);

/**
 * Reads the child process's report.
 */
const decodeReport = Schema.decodeUnknownEffect(ReportSchema);

/**
 * A module that stands in for a tool's bin: it turns the compile cache on for its own bundle and reports the folders.
 */
const binModule = (compileCache: string) => {
  return unindent`
    import { enableCompileCache } from '${compileCache}';
    import { getCompileCacheDir } from 'node:module';

    const folder = enableCompileCache(import.meta.url, 'stand-in');

    globalThis.process.stdout.write(JSON.stringify({ cache: getCompileCacheDir(), folder }));
  `;
};

layer(NodeServices.layer)('Compile cache', (it) => {
  it.effect("keeps Node's compile cache in the package's node_modules/.cache, outside the bundle's folder, by the bundle's real path", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const compileCache = path.resolve(import.meta.dirname, '../../src/app/compile-cache.ts');
      const install = yield* temporaryDirectory();

      const real = yield* temporaryDirectory({
        'dist/bin.mjs': binModule(compileCache),
        'package.json': '{}',
      });

      const bundle = path.join(real, 'dist');
      const linked = path.join(install, 'dist');

      yield* fileSystem.symlink(bundle, linked);

      const run = yield* runProcess(
        ChildProcess.make('node', [path.join(linked, 'bin.mjs')], {
          // Without what `test:coverage` sets for its own process, which turns the compile cache off.
          env: {
            NODE_COMPILE_CACHE: undefined,
            NODE_DISABLE_COMPILE_CACHE: undefined,
            NODE_V8_COVERAGE: undefined,
          },
          extendEnv: true,
          forceKillAfter: WRITE_GRACE,
          stdin: 'ignore',
        }),
      );

      const report = yield* decodeReport(run.stdout);

      // Node keeps one folder per Node version and platform below the folder it is given.
      assert.deepStrictEqual([report.folder, path.dirname(report.cache)], [bundle, path.join(real, 'node_modules', '.cache', 'stand-in', 'compile-cache')]);
    });
  });

  it.effect("keeps the cache in the package's node_modules/.cache when the bin runs from the source folder src/app", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const compileCache = path.resolve(import.meta.dirname, '../../src/app/compile-cache.ts');

      const real = yield* temporaryDirectory({
        'package.json': '{}',
        'src/app/bin.ts': binModule(compileCache),
      });

      const run = yield* runProcess(
        ChildProcess.make('node', [path.join(real, 'src/app/bin.ts')], {
          env: {
            NODE_COMPILE_CACHE: undefined,
            NODE_DISABLE_COMPILE_CACHE: undefined,
            NODE_V8_COVERAGE: undefined,
          },
          extendEnv: true,
          forceKillAfter: WRITE_GRACE,
          stdin: 'ignore',
        }),
      );

      const report = yield* decodeReport(run.stdout);

      assert.deepStrictEqual(path.dirname(report.cache), path.join(real, 'node_modules', '.cache', 'stand-in', 'compile-cache'));
    });
  });
});
