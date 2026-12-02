import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Path, Schema } from 'effect';
import { ChildProcess } from 'effect/process';

import { binEnvironment } from '#tests/helpers/bundled-bin.ts';

/**
 * The executables the package manifest links.
 */
const ManifestSchema = Schema.Struct({
  bin: Schema.Record(Schema.String, Schema.String),
  version: Schema.String,
});

/**
 * Reads the package manifest's JSON.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(ManifestSchema));

/**
 * The committed stand-in the manifest links as `harness-kit`, from this file's folder.
 */
const LINKED_BIN = ['..', '..', 'bin', 'harness-kit.mjs'];

/**
 * The permission bits that let the owner, the group and others run a file.
 */
const EXECUTABLE_BITS = 0o111;

/**
 * Runs a bin file with Node on the given arguments.
 */
const runBin = (bin: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make('node', [bin, ...args], {
      env: binEnvironment(),
      extendEnv: true,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );
};

layer(NodeServices.layer)('The harness-kit command as npm links it', (it) => {
  it.effect('links the committed, executable bin/harness-kit.mjs, which exists before dist/ is built', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', 'package.json'));
      const manifest = yield* decodeManifest(text);
      const info = yield* fileSystem.stat(path.join(import.meta.dirname, ...LINKED_BIN));

      assert.deepStrictEqual(manifest.bin, {
        'harness-kit': './bin/harness-kit.mjs',
      });
      assert.strictEqual(info.mode & EXECUTABLE_BITS, EXECUTABLE_BITS);
    });
  });

  it.effect('runs the bundled bin with its arguments once the kit is built, reporting the version of the package', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', 'package.json'));
      const manifest = yield* decodeManifest(text);

      const run = yield* runBin(path.join(import.meta.dirname, ...LINKED_BIN), ['--version']);

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, `harness-kit v${manifest.version}\n`]);
    });
  });

  it.effect('says how to build the kit and exits with 2 where dist/ is not built yet', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const checkout = yield* temporaryDirectory();
      const copy = path.join(checkout, 'bin', 'harness-kit.mjs');

      yield* fileSystem.makeDirectory(path.dirname(copy));
      yield* fileSystem.copyFile(path.join(import.meta.dirname, ...LINKED_BIN), copy);

      const run = yield* runBin(copy, ['settings', 'check']);

      assert.deepStrictEqual([run.exitCode, run.stdout], [2, '']);
      assert.include(run.stderr, 'harness-kit is not built, so it cannot run: install the dependencies with npm ci');
    });
  });
});
