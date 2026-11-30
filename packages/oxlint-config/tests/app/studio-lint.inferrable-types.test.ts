import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Path, pipe, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { STUDIO_LINT } from '#src/app/studio-lint.ts';

/**
 * Oxlint configuration that enables only the preset's `no-inferrable-types` entry.
 */
const OxlintConfig = Schema.fromJsonString(
  Schema.Struct({
    rules: Schema.Record(Schema.String, Schema.Unknown),
  }),
);

/**
 * The source each probe file holds, by file name: an annotated default of a parameter and of a variable.
 */
const PROBES = [
  {
    file: 'parameter.ts',
    source: 'export const read = (unreadable: number = 0) => unreadable;\n',
  },
  {
    file: 'variable.ts',
    source: 'export const unreadable: number = 0;\n',
  },
];

/**
 * How long Oxlint gets to stop before it is killed.
 */
const OXLINT_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * The printed report of one Oxlint run, with only the preset's `no-inferrable-types` entry, on one module per probe.
 */
const lintProbes = Effect.fn('lintProbes')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const root = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'inferrable-parameters-',
  });

  const config = path.join(root, 'oxlint.json');

  const configText = yield* Schema.encodeEffect(OxlintConfig)({
    rules: {
      'typescript/no-inferrable-types': STUDIO_LINT.rules?.['typescript/no-inferrable-types'],
    },
  });

  yield* fileSystem.writeFileString(config, configText);

  const files = yield* Effect.forEach(
    PROBES,
    ({ file, source }) => {
      const target = path.join(root, file);

      return fileSystem.writeFileString(target, source).pipe(Effect.as(target));
    },
    {
      concurrency: 1,
    },
  );

  return yield* childProcessSpawner.string(
    ChildProcess.make('oxlint', ['--config', config, ...files], {
      forceKillAfter: OXLINT_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
    {
      includeStderr: true,
    },
  );
}, Effect.scoped);

layer(NodeServices.layer)('the inferrable types entry of the preset, run through the Oxlint CLI', (it) => {
  it.effect('allows an annotated default of a parameter, which an Effect.fn generator needs, and reports a variable', () => {
    return Effect.gen(function* () {
      const output = yield* lintProbes();

      const flagged = Array.filter(PROBES, ({ file }) => {
        return pipe(output, String.includes(file));
      });

      assert.deepStrictEqual(
        Array.map(flagged, ({ file }) => {
          return file;
        }),
        ['variable.ts'],
      );
      assert.match(output, /no-inferrable-types/u);
    });
  });
});
