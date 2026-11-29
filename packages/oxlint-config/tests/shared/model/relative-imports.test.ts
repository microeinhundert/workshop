import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Path, pipe, Schema, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { STUDIO_LINT } from '#src/app/studio-lint.ts';

/**
 * Oxlint configuration that enables only the preset's `no-restricted-imports` entry.
 */
const OxlintConfig = Schema.fromJsonString(
  Schema.Struct({
    rules: Schema.Record(Schema.String, Schema.Unknown),
  }),
);

/**
 * The module name each probe file imports, by file name.
 */
const PROBE_IMPORTS = [
  {
    file: 'one-deep.ts',
    source: './a/b.ts',
  },
  {
    file: 'two-up.ts',
    source: '../../a/b.ts',
  },
  {
    file: 'subpath.ts',
    source: '#src/a/b.ts',
  },
];

/**
 * How long Oxlint gets to stop before it is killed.
 */
const OXLINT_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Everything a stream of Oxlint output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * The printed report of one Oxlint run, with only the preset's `no-restricted-imports` entry, on one module per probe import.
 */
const lintProbeImports = Effect.fn('lintProbeImports')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const root = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'relative-imports-',
  });

  const config = path.join(root, 'oxlint.json');

  const configText = yield* Schema.encodeEffect(OxlintConfig)({
    rules: {
      'eslint/no-restricted-imports': STUDIO_LINT.rules?.['eslint/no-restricted-imports'],
    },
  });

  yield* fileSystem.writeFileString(config, configText);

  const files = yield* Effect.forEach(
    PROBE_IMPORTS,
    ({ file, source }) => {
      const target = path.join(root, file);

      return fileSystem.writeFileString(target, `import { value } from '${source}';\nexport const reexported = value;\n`).pipe(Effect.as(target));
    },
    {
      concurrency: 1,
    },
  );

  const handle = yield* childProcessSpawner.spawn(
    ChildProcess.make('oxlint', ['--config', config, ...files], {
      forceKillAfter: OXLINT_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
    concurrency: 2,
  });

  return String.concat(stdout, stderr);
}, Effect.scoped);

layer(NodeServices.layer)('the relative import globs of the preset, run through the Oxlint CLI', (it) => {
  it.effect('reject relative specifiers at any depth and leave subpath imports alone', () => {
    return Effect.gen(function* () {
      const output = yield* lintProbeImports();

      const flagged = Array.filter(PROBE_IMPORTS, ({ file }) => {
        return pipe(output, String.includes(file));
      });

      assert.deepStrictEqual(
        Array.map(flagged, ({ file }) => {
          return file;
        }),
        ['one-deep.ts', 'two-up.ts'],
      );
      assert.match(output, /no-restricted-imports/u);
    });
  });
});
