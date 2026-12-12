import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Duration, Effect, FileSystem, Path, Schema } from 'effect';
import { TestClock } from 'effect/testing';

import { binRepository, packageRoot, plainBin, runBin, runBinFile } from '#tests/helpers/bundled-bin.ts';

/**
 * How long a run may take before the test counts it as hanging: far longer than a run of the bin takes.
 */
const HANG = Duration.seconds(20);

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

layer(NodeServices.layer)('The bin as a process', (it) => {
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
      yield* fileSystem.copyFile(path.join(source, 'dist', 'cli.mjs'), path.join(copy, 'dist', 'cli.mjs'));

      const run = yield* runBinFile(plainBin(path.join(copy, 'bin', 'workspace-checks.mjs')), copy, ['check']);

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'workspace-checks could not load its command line');
      assert.include(run.stderr, 'npm run build -w @microeinhundert/workspace-checks');
    });
  });

  it.effect('exits with 2, naming the build to run, when the bundle itself cannot be loaded', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const source = yield* packageRoot;
      const copy = yield* fileSystem.makeTempDirectoryScoped();

      // The bin and a bundle cut off mid-write, which does not parse.
      yield* fileSystem.makeDirectory(path.join(copy, 'bin'));
      yield* fileSystem.makeDirectory(path.join(copy, 'dist'));
      yield* fileSystem.copyFile(path.join(source, 'bin', 'workspace-checks.mjs'), path.join(copy, 'bin', 'workspace-checks.mjs'));
      yield* fileSystem.writeFileString(path.join(copy, 'dist', 'cli.mjs'), 'export const truncated = (');

      const run = yield* runBinFile(plainBin(path.join(copy, 'bin', 'workspace-checks.mjs')), copy, ['check']);

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'workspace-checks could not load its command line');
      assert.include(run.stderr, 'npm run build -w @microeinhundert/workspace-checks');
    });
  });
});
