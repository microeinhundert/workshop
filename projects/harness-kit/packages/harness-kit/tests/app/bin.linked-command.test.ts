import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Schema } from 'effect';
import { ChildProcess } from 'effect/process';

import { binEnvironment } from '#tests/helpers/bundled-bin.ts';

/**
 * The version the package manifest gives, which the bin reports.
 */
const ManifestSchema = Schema.Struct({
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
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * A package laid out as the kit is in its repository, with a bin source that answers from a module it imports by the
 * package's own name: the import reaches `src/` only under the export condition the stand-in adds when it runs the
 * source, and `dist/entry.mjs` is never there.
 */
const SOURCE_PACKAGE = {
  // JSON as text, since the order of an export's conditions is what Node matches them in: `default` comes last.
  'package.json': '{"name":"probe-kit","type":"module","imports":{"#bin/*":"./bin/*"},"exports":{".":{"microeinhundert-source":"./src/app/entry.ts","default":"./dist/entry.mjs"}}}\n',
  'src/app/bin.ts': "import { origin } from 'probe-kit';\n\nprocess.stdout.write(origin + ': ' + process.argv.slice(2).join(' ') + '\\n');\n",
  'src/app/entry.ts': "export const origin: string = 'source';\n",
};

/**
 * The manifest of a package that holds only the stand-in: the subpath import of the launcher beside it.
 */
const STAND_IN_MANIFEST = '{"type":"module","imports":{"#bin/*":"./bin/*"}}\n';

/**
 * Copies the committed stand-in and the kit launcher beside it to `copy`, the stand-in's path in another package.
 */
const copyStandIn = Effect.fnUntraced(function* (copy: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const linked = path.join(import.meta.dirname, ...LINKED_BIN);

  yield* fileSystem.copyFile(linked, copy);
  yield* fileSystem.copyFile(path.join(path.dirname(linked), 'kit-launcher.mjs'), path.join(path.dirname(copy), 'kit-launcher.mjs'));
});

/**
 * Copies the committed stand-in into a temporary package holding the given files, and runs it with `settings check`.
 */
const runStandInWith = Effect.fnUntraced(function* (files: { readonly [file: string]: string }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const checkout = yield* temporaryDirectory({
    'package.json': STAND_IN_MANIFEST,
    ...files,
  });

  const copy = path.join(checkout, 'bin', 'harness-kit.mjs');

  yield* fileSystem.makeDirectory(path.dirname(copy), {
    recursive: true,
  });
  yield* copyStandIn(copy);

  return yield* runBin(copy, ['settings', 'check']);
});

layer(NodeServices.layer)('The harness-kit command as npm links it', (it) => {
  it.effect('runs the bin from src/, resolving the package to its sources, where dist/ is not built', () => {
    return Effect.gen(function* () {
      const run = yield* runStandInWith(SOURCE_PACKAGE);

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, 'source: settings check\n']);
      assert.include(run.stderr, 'harness-kit: dist/cli.mjs is not built, so it runs from src/');
    });
  });

  it.effect('runs the bin from src/ where the bundle itself cannot be loaded', () => {
    return Effect.gen(function* () {
      const run = yield* runStandInWith({
        ...SOURCE_PACKAGE,
        'dist/cli.mjs': 'export const truncated = (',
      });

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, 'source: settings check\n']);
      assert.include(run.stderr, 'harness-kit: dist/cli.mjs could not be loaded');
    });
  });

  it.effect('says the bundle cannot load and exits with 2 where it is cut off and there is no source', () => {
    return Effect.gen(function* () {
      const run = yield* runStandInWith({
        'dist/cli.mjs': 'export const truncated = (',
      });

      assert.deepStrictEqual([run.exitCode, run.stdout], [2, '']);
      assert.include(run.stderr, 'harness-kit cannot run: dist/cli.mjs could not be loaded');
    });
  });

  it.effect('has a committed, executable bin/harness-kit.mjs, which exists before dist/ is built', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const info = yield* fileSystem.stat(path.join(import.meta.dirname, ...LINKED_BIN));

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

      const checkout = yield* temporaryDirectory({
        'package.json': STAND_IN_MANIFEST,
      });

      const copy = path.join(checkout, 'bin', 'harness-kit.mjs');

      yield* fileSystem.makeDirectory(path.dirname(copy));
      yield* copyStandIn(copy);

      const run = yield* runBin(copy, ['settings', 'check']);

      assert.deepStrictEqual([run.exitCode, run.stdout], [2, '']);
      assert.include(run.stderr, 'harness-kit cannot run: dist/cli.mjs is not built.');
      assert.include(run.stderr, 'Fix: Run `npm ci` or `npm run build -w @microeinhundert/harness-kit`');
    });
  });
});
