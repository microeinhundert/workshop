import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, pipe, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { packageRoot } from '#tests/helpers/bundled-bin.ts';

/**
 * How long the case may run: one `npm pack --dry-run`, which reads the package's files and writes nothing.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(1));

/**
 * The files the tarball holds beside the build: the manifest, the committed stand-in bin, the README, the license and
 * the changelog.
 */
const PACKED_SOURCES = ['CHANGELOG.md', 'LICENSE', 'README.md', 'bin/workspace-checks.mjs', 'package.json'];

/**
 * The build's entries the published package names (its bin and its exports), each of which the tarball must hold.
 */
const PACKED_ENTRIES = ['dist/cli.mjs', 'dist/effect.d.mts', 'dist/effect.mjs', 'dist/testing.d.mts', 'dist/testing.mjs', 'dist/workspace-checks.d.mts', 'dist/workspace-checks.mjs'];

/**
 * What `npm pack --json` prints, as far as the test reads it: the path of every file of each tarball.
 */
const decodePackReport = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Array(
      Schema.Struct({
        files: Schema.Array(
          Schema.Struct({
            path: Schema.String,
          }),
        ),
      }),
    ),
  ),
);

/**
 * Whether a file of the tarball is a module of the build or its declarations.
 */
const isBuiltModule = (file: string): boolean => {
  if (!String.startsWith(file, 'dist/')) {
    return false;
  }

  return String.endsWith(file, '.mjs') || String.endsWith(file, '.d.mts');
};

/**
 * The files `npm pack` would put into the package's tarball, read from a dry run that writes nothing. The package's
 * folder is given to npm explicitly, since `npm run` hands the tests a `npm_config_prefix` that would otherwise point
 * npm elsewhere.
 */
const packedFiles = Effect.gen(function* () {
  const root = yield* packageRoot;

  const pack = yield* runProcess(
    ChildProcess.make('npm', ['pack', root, '--dry-run', '--json', '--ignore-scripts'], {
      cwd: root,
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(pack.exitCode, 0, pack.stderr);

  const report = yield* decodePackReport(pack.stdout);

  return pipe(
    report,
    Array.flatMap(({ files }) => {
      return files;
    }),
    Array.map(({ path }) => {
      return path;
    }),
  );
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('The packed package', (it) => {
  it.effect(
    'holds only the build, the bin, the manifest, the README, the license and the changelog',
    () => {
      return Effect.gen(function* () {
        const files = yield* packedFiles;

        const strays = Array.filter(files, (file) => {
          return !isBuiltModule(file) && !Array.contains(PACKED_SOURCES, file);
        });

        const missing = Array.difference([...PACKED_SOURCES, ...PACKED_ENTRIES], files);

        assert.deepStrictEqual(strays, [], 'the tarball holds files the package does not publish');
        assert.deepStrictEqual(missing, [], 'the tarball lacks files the package publishes');
      });
    },
    CASE_TIMEOUT,
  );
});
