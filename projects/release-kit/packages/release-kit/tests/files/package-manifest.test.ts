import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Path, pipe, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long a case may run: `npm pack --dry-run` takes about a second.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The entries at the top of the package that npm may publish: the command line's stub, the bundles, the manifest, and
 * the README, license and changelog npm shows.
 */
const PUBLISHED = ['CHANGELOG.md', 'LICENSE', 'README.md', 'bin', 'dist', 'package.json'];

/**
 * What `npm pack --dry-run --json` prints: the files of each package it would pack.
 */
const decodePackList = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.NonEmptyArray(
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
 * The entries at the top of the package that `npm pack` would publish, each once, in order.
 */
const packedEntries = Effect.gen(function* () {
  const path = yield* Path.Path;
  const folder = path.join(import.meta.dirname, '..', '..');

  const run = yield* runProcess(
    ChildProcess.make('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
      cwd: folder,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0), run.stderr);

  const [packed] = yield* decodePackList(run.stdout);

  return pipe(
    packed.files,
    Array.map((file) => {
      return pipe(file.path, String.split('/'), Array.headNonEmpty);
    }),
    Array.dedupe,
    Array.sort(String.Order),
  );
});

layer(NodeServices.layer)("release-kit's manifest", (it) => {
  it.effect(
    'publishes only the bin, the bundles, the README, the license and the changelog',
    () => {
      return Effect.gen(function* () {
        const entries = yield* packedEntries;

        assert.deepStrictEqual(Array.difference(entries, PUBLISHED), []);
        assert.includeMembers(entries, ['CHANGELOG.md', 'LICENSE', 'README.md', 'bin']);
      });
    },
    CASE_TIMEOUT,
  );
});
