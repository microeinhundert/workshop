import { Duration, Effect, FileSystem, Path, Schema, String, Tuple } from 'effect';
import { ChildProcess, type ChildProcessSpawner } from 'effect/process';

import { toolRun } from '#tests/helpers/tool-run.ts';

/**
 * A JavaScript plugin of a probe's configuration: its name and the file URL of its module.
 */
const JsPlugin = Schema.Struct({
  name: Schema.String,
  specifier: Schema.String,
});

/**
 * The Oxlint configuration a probe lints with: the entries of the preset under test, copied as the preset holds them.
 */
const ProbeConfigCodec = Schema.fromJsonString(
  Schema.Struct({
    categories: Schema.optionalKey(Schema.Unknown),
    jsPlugins: Schema.Array(JsPlugin).pipe(Schema.optionalKey),
    plugins: Schema.Array(Schema.String).pipe(Schema.optionalKey),
    rules: Schema.Record(Schema.String, Schema.Unknown),
    settings: Schema.optionalKey(Schema.Unknown),
  }),
);

/**
 * The Oxlint configuration of a probe.
 */
export type ProbeConfig = typeof ProbeConfigCodec.Type;

/**
 * A module a probe lints: its file name and its source.
 */
export interface ProbeModule {
  readonly file: string;
  readonly source: string;
}

/**
 * The exit code and the printed report, standard output then standard error, of one Oxlint run.
 */
export interface OxlintRun {
  readonly exitCode: ChildProcessSpawner.ExitCode;
  readonly output: string;
}

/**
 * What one probe run left: Oxlint's exit code, its printed report and the source of each module afterwards, in the
 * order given.
 */
export interface ProbeRun extends OxlintRun {
  readonly sources: readonly string[];
}

/**
 * How long Oxlint gets to stop before it is killed.
 */
const OXLINT_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Runs the Oxlint CLI once with the given arguments and returns its exit code and its printed report, standard output
 * then standard error, read as {@link toolRun} reads them.
 */
export const oxlintRun = Effect.fn('oxlintRun')(function* (args: readonly string[]) {
  const { exitCode, stderr, stdout } = yield* toolRun(
    ChildProcess.make('oxlint', args, {
      forceKillAfter: OXLINT_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  const run: OxlintRun = {
    exitCode,
    output: String.concat(stdout, stderr),
  };

  return run;
});

/**
 * The configuration file and the module files of a probe, written into a temporary directory of the scope.
 */
const writeProbe = Effect.fn('writeProbe')(function* (config: ProbeConfig, modules: readonly ProbeModule[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'oxlint-probe-',
  });

  const configFile = path.join(root, 'oxlint.json');
  const configText = yield* Schema.encodeEffect(ProbeConfigCodec)(config);

  yield* fileSystem.writeFileString(configFile, configText);

  const files = yield* Effect.forEach(
    modules,
    ({ file, source }) => {
      const target = path.join(root, file);

      return fileSystem.writeFileString(target, source).pipe(Effect.as(target));
    },
    {
      concurrency: 1,
    },
  );

  return Tuple.make(configFile, files);
});

/**
 * Writes the modules and the configuration into a temporary directory, runs the Oxlint CLI on the modules once with the
 * given flags (such as `--fix`), and returns its report with the modules as the run left them.
 */
export const lintProbe = Effect.fn('lintProbe')(function* (config: ProbeConfig, modules: readonly ProbeModule[], flags: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const [configFile, files] = yield* writeProbe(config, modules);

  const { exitCode, output } = yield* oxlintRun(['--config', configFile, ...flags, ...files]);

  const sources = yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.readFileString(file);
    },
    {
      concurrency: 1,
    },
  );

  const run: ProbeRun = {
    exitCode,
    output,
    sources,
  };

  return run;
}, Effect.scoped);
