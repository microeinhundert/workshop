import { Array, Duration, Effect, FileSystem, Path, pipe, Predicate, Record, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { toolRun } from '#tests/helpers/tool-run.ts';

/**
 * How long the lint run gets to stop before it is killed.
 */
export const LINT_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * The folder of the package that holds the fixture folders of the runs, as a path from the package: each run gets a
 * folder of its own below it, in the package so the configuration still resolves from there.
 */
const FIXTURE_PARENT = 'tests';

/**
 * The start of every fixture folder's name. The package's own lint and type check run beside its tests,
 * and a module they list that a run then removes fails them ("Expected file … to be in program", #1635),
 * so neither ever lists one: the leading dot keeps the folders out of the `tests/**` of the package's
 * `tsconfig.json`, whose wildcards skip hidden folders, and the root `.gitignore` names them, so
 * Oxlint's walk of the package skips them while a run that names a module still lints it.
 */
const FIXTURE_PREFIX = '.lint-probe-';

/**
 * The modules of a run that a specifier resolves to: each specifier a module imports by (`#src/app/lint/example.ts`,
 * which exists only once the code under test does) with the index of the module it stands for.
 */
export type FixtureImports = {
  readonly [Key in string]: number;
};

/**
 * Encodes a JSON value as text.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The TypeScript configuration of a fixture folder, which the folder's modules are linted
 * against now that the package's own leaves them out: the package's, with the folder's
 * modules as its files and the specifiers they import by mapped to their modules.
 */
const fixtureTsconfig = Effect.fn('fixtureTsconfig')(function* (imports: FixtureImports) {
  const text = yield* encodeJson({
    compilerOptions: {
      paths: Record.map(imports, (index) => {
        return [`./probe-${index}.ts`];
      }),
    },
    extends: '../../tsconfig.json',
    include: ['*.ts'],
  });

  return String.concat(text, '\n');
});

/**
 * Whether a line of a report is the finding of `house/package-layout` about the
 * fixture folder's own name (`.lint-probe-…` is no kebab-case folder), which
 * every module of the folder gets and which says nothing about the module.
 */
const isProbeFolderFinding = (line: string): boolean => {
  return String.includes(line, `\`${FIXTURE_PREFIX}`) && String.includes(line, 'house(package-layout)');
};

/**
 * Writes the fixture modules to one folder of their own below {@link FIXTURE_PARENT}, which two runs at once never
 * share (`probe-0.ts`, `probe-1.ts`, in the order given), beside the `tsconfig.json` that `fixtureTsconfig` writes for
 * them, and removes the folder when the scope closes. Returns each module's path from the package, in the order given.
 */
export const writeFixtures = Effect.fn('writeFixtures')(function* (sources: readonly string[], imports: FixtureImports = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* fileSystem.makeTempDirectoryScoped({
    directory: path.resolve(FIXTURE_PARENT),
    prefix: FIXTURE_PREFIX,
  });

  const tsconfig = yield* fixtureTsconfig(imports);

  yield* fileSystem.writeFileString(path.join(folder, 'tsconfig.json'), tsconfig);

  return yield* Effect.forEach(
    sources,
    (source, index) => {
      return Effect.gen(function* () {
        const file = path.join(folder, `probe-${index}.ts`);

        yield* fileSystem.writeFileString(file, source);

        return path.relative(path.resolve('.'), file);
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Lints the modules through the effect-tsgo wrapper (`effect-tsgo --tsrs-lint vp lint`), which loads the
 * `effecttsgo` plugin that the Oxlint probe and the plain `oxlint` binary refuse ("Unknown plugin"), with
 * this package's own configuration, in one run, and returns the exit code, the printed report, standard
 * output then standard error, and for each module, in the order given, the lines of the report that name it.
 * The modules are written to one fixture folder of the run's own in the package and removed after it, so
 * runs at once, of one test file or of several, never see each other's modules. The report leaves out the
 * finding about the fixture folder's own name, and `imports` maps a specifier the modules import by to the
 * module it stands for. A table of shapes lints them in one run (each run takes about 1.5 s), one module per
 * shape. The report is asked for in the `unix` format (`<file>:<line>:<column>: <message> [Error/<rule>]`),
 * one line per diagnostic: the default format depends on the environment, and in the few variables a
 * cached script is given it is the graphical one, whose lines do not start with the module's path.
 */
export const wrapperLintAll = Effect.fn('wrapperLintAll')(function* (
  sources: readonly string[],
  options: {
    readonly imports?: FixtureImports;
  } = {},
) {
  const path = yield* Path.Path;

  const fixtures = yield* writeFixtures(sources, options.imports);

  const { exitCode, stderr, stdout } = yield* toolRun(
    ChildProcess.make('effect-tsgo', ['--tsrs-lint', 'vp', 'lint', '--format', 'unix', ...fixtures], {
      cwd: path.resolve('.'),
      forceKillAfter: LINT_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  const lines = pipe(String.concat(stdout, stderr), String.split('\n'), Array.filter(Predicate.not(isProbeFolderFinding)));

  const output = Array.join(lines, '\n');

  return {
    exitCode,
    output,
    outputs: Array.map(fixtures, (fixture) => {
      return pipe(lines, Array.filter(String.startsWith(`${fixture}:`)), Array.join('\n'));
    }),
  };
}, Effect.scoped);

/**
 * Lints one module like {@link wrapperLintAll}, and returns the exit code and the
 * printed report. The module is written to a fixture folder of the run's own.
 */
export const wrapperLint = Effect.fn('wrapperLint')(function* (source: string) {
  const { exitCode, output } = yield* wrapperLintAll([source]);

  return {
    exitCode,
    output,
  };
});
