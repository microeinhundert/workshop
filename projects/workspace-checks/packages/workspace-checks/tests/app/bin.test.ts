import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path, pipe, Schema, String } from 'effect';
import { TestClock } from 'effect/testing';

import { binRepository, packageRoot, plainBin, runBin, runBinFile } from '#tests/helpers/bundled-bin.ts';

/**
 * How long a run may take before the test counts it as hanging: far longer than a run of the bin takes.
 */
const HANG = Duration.seconds(20);

/**
 * The module the bundle's entry loads its command line from, read from the entry's text.
 */
const PROGRAM_IMPORT = /import\([`"]\.\/([^`"]+)[`"]\)/u;

/**
 * Decodes the package's manifest, as far as the tests read it: the version it publishes.
 */
const decodeManifest = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      version: Schema.String,
    }),
  ),
);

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
 * Copies the committed stand-in into a temporary package holding the given files, and runs it with `check`.
 */
const runStandInWith = Effect.fnUntraced(function* (files: { readonly [file: string]: string }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = yield* packageRoot;

  const copy = yield* temporaryDirectory({
    'package.json': STAND_IN_MANIFEST,
    ...files,
  });

  yield* fileSystem.makeDirectory(path.join(copy, 'bin'), {
    recursive: true,
  });
  yield* fileSystem.copyFile(path.join(source, 'bin', 'workspace-checks.mjs'), path.join(copy, 'bin', 'workspace-checks.mjs'));
  yield* fileSystem.copyFile(path.join(source, 'bin', 'kit-launcher.mjs'), path.join(copy, 'bin', 'kit-launcher.mjs'));

  return yield* runBinFile(plainBin(path.join(copy, 'bin', 'workspace-checks.mjs')), copy, ['check']);
});

layer(NodeServices.layer)('The bin as a process', (it) => {
  it.effect('runs the bin from src/, resolving the package to its sources, where dist/ is not built', () => {
    return Effect.gen(function* () {
      const run = yield* runStandInWith(SOURCE_PACKAGE);

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, 'source: check\n']);
      assert.include(run.stderr, 'workspace-checks: dist/cli.mjs is not built, so it runs from src/');
    });
  });

  it.effect('runs the bin from src/ where the bundle itself cannot be loaded', () => {
    return Effect.gen(function* () {
      const run = yield* runStandInWith({
        ...SOURCE_PACKAGE,
        'dist/cli.mjs': 'export const truncated = (',
      });

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, 'source: check\n']);
      assert.include(run.stderr, 'workspace-checks: dist/cli.mjs could not be loaded');
    });
  });

  it.effect('ends once it has answered, even when the configuration keeps a timer running', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository({
        'workspace-checks.config.ts': unindent`
          setInterval(() => {}, 1000);

          export default { checks: [] };
        `,
      });

      // Live clock: the deadline is for a real child process that hangs, which never moves the test clock.
      const run = yield* runBin(root, ['check']).pipe(Effect.timeout(HANG), TestClock.withLive);

      assert.deepStrictEqual([run.exitCode, run.stderr], [0, '']);
    });
  });

  it.effect('exits with 2 for a verdict command run with --help, which answers nothing', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository({
        'workspace-checks.config.ts': 'export default { checks: [] };\n',
      });

      const run = yield* runBin(root, ['check', '--help']);

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stdout, 'check');
      assert.include(run.stderr, 'no verdict');
    });
  });

  it.effect('says in the help of check what --json writes to standard output and what to standard error', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository({
        'workspace-checks.config.ts': 'export default { checks: [] };\n',
      });

      const run = yield* runBin(root, ['check', '--help']);

      assert.match(run.stdout, /--json[^\n]*standard output[^\n]*standard error/v);
    });
  });

  it.effect('reports the version of the package, read from its manifest, and exits with 2, since a version is no verdict', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* packageRoot;
      const manifest = yield* Effect.flatMap(fileSystem.readFileString(path.join(root, 'package.json')), decodeManifest);

      const run = yield* runBin(root, ['--version']);

      assert.deepStrictEqual([run.exitCode, run.stdout], [2, `workspace-checks v${manifest.version}\n`]);
    });
  });

  it.effect('exits with 2, naming the build to run, when the command line cannot be loaded', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const source = yield* packageRoot;
      const copy = yield* fileSystem.makeTempDirectoryScoped();

      // The bin and the bundle's entry without the chunk the entry loads, as a build stopped half-way leaves them.
      yield* fileSystem.makeDirectory(path.join(copy, 'bin'));
      yield* fileSystem.makeDirectory(path.join(copy, 'dist'));
      yield* fileSystem.copyFile(path.join(source, 'bin', 'workspace-checks.mjs'), path.join(copy, 'bin', 'workspace-checks.mjs'));
      yield* fileSystem.copyFile(path.join(source, 'bin', 'kit-launcher.mjs'), path.join(copy, 'bin', 'kit-launcher.mjs'));
      yield* fileSystem.copyFile(path.join(source, 'dist', 'cli.mjs'), path.join(copy, 'dist', 'cli.mjs'));
      yield* fileSystem.writeFileString(path.join(copy, 'package.json'), STAND_IN_MANIFEST);

      const run = yield* runBinFile(plainBin(path.join(copy, 'bin', 'workspace-checks.mjs')), copy, ['check']);

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'workspace-checks could not load its command line');
      assert.include(run.stderr, 'npm run build -w @microeinhundert/workspace-checks');
    });
  });

  it.effect('exits with 2, telling what was thrown, when the command line throws a value no conversion turns into a text', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const source = yield* packageRoot;
      const entry = yield* fileSystem.readFileString(path.join(source, 'dist', 'cli.mjs'));
      const program = yield* pipe(entry, String.match(PROGRAM_IMPORT), Effect.fromOption);

      const run = yield* runStandInWith({
        [`dist/${program[1]}`]: "throw Object.create(null, { code: { enumerable: true, value: 'ENOLOAD' } });\n",
        'dist/cli.mjs': entry,
      });

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, "workspace-checks could not load its command line: [Object: null prototype] { code: 'ENOLOAD' }\nFix: ");
    });
  });

  it.effect('exits with 2, naming the build to run, when the bundle itself cannot be loaded and there is no source', () => {
    return Effect.gen(function* () {
      // The bin and a bundle cut off mid-write, which does not parse, as the published package would hold them.
      const run = yield* runStandInWith({
        'dist/cli.mjs': 'export const truncated = (',
      });

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'workspace-checks cannot run: dist/cli.mjs could not be loaded');
      assert.include(run.stderr, 'npm run build -w @microeinhundert/workspace-checks');
    });
  });
});
