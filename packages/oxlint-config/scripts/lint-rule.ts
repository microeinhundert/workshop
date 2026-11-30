import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Array, Console, Duration, Effect, FileSystem, Function, Option, Path, pipe, Result, Schema, Stdio, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { LintRunFailed, RuleNotNamed } from './lint-rule-failures.ts';

/**
 * How long a lint run gets to stop when this script is interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * How many packages are linted at once: Oxlint spreads one package over the cores already, so a few runs overlap the
 * time each spends starting the type-aware tool and reading its report.
 */
const PACKAGE_CONCURRENCY = 3;

/**
 * Where a diagnostic points.
 */
const SpanSchema = Schema.Struct({
  column: Schema.Finite,
  line: Schema.Finite,
});

/**
 * The label of a diagnostic: the span it marks.
 */
const LabelSchema = Schema.Struct({
  span: SpanSchema,
});

/**
 * The part of Oxlint's JSON report this script reads: each diagnostic's rule, message, file and positions.
 */
const ReportSchema = Schema.fromJsonString(
  Schema.Struct({
    diagnostics: Schema.Array(
      Schema.Struct({
        code: Schema.String,
        filename: Schema.String,
        labels: Schema.Array(LabelSchema),
        message: Schema.String,
      }),
    ),
  }),
);

/**
 * Reads the report a lint run printed.
 */
const decodeReport = Schema.decodeEffect(ReportSchema);

/**
 * The diagnostic code of the rule the command line names, as the report reads it (`studio(no-throw)`): `no-throw` and
 * `studio/no-throw` name the same rule.
 */
const diagnosticCode = (name: string): string => {
  return `studio(${pipe(name, String.replace('studio/', ''))})`;
};

/**
 * The paths of the entries of a directory of the workspace, in name order.
 */
const entriesOf = Effect.fn('entriesOf')(function* (root: string, group: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(path.join(root, group));

  return Array.map(Array.sort(names, String.Order), (name) => {
    return path.join(root, group, name);
  });
});

/**
 * The directories of the workspace's applications and packages that lint with their own configuration: the children of
 * `apps` and `packages` that hold a `vite.config.ts`.
 */
const lintedPackages = Effect.fn('lintedPackages')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const candidates = yield* Effect.forEach(
    ['apps', 'packages'],
    (group) => {
      return entriesOf(root, group);
    },
    {
      concurrency: 1,
    },
  );

  return yield* Effect.filter(
    Array.flatten(candidates),
    (directory) => {
      return fileSystem.exists(path.join(directory, 'vite.config.ts'));
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Where a diagnostic is, `line:column` of its first label.
 */
const positionOf = (labels: readonly (typeof LabelSchema.Type)[]): string => {
  return pipe(
    Array.head(labels),
    Option.map(({ span }) => {
      return `${span.line}:${span.column}`;
    }),
    Option.getOrElse(Function.constant('1:1')),
  );
};

/**
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * The failure of a lint run of a package, with what went wrong in its message: `runMain` prints the message, and a
 * field of the failure would stay out of the report. The tool's standard error is printed before any failure, so the
 * message points to it rather than repeating it.
 */
const runFailed = (name: string, detail: string, cause: unknown) => {
  return LintRunFailed.make({
    cause,
    message: `The lint run of ${name} failed: ${detail}`,
  });
};

/**
 * Runs the lint of one package, named in its failure, prints its standard error and returns its standard output and exit code. The process is scoped to this call, which stops it when
 * the call is interrupted, and both outputs are read to their end at once, so a tool that writes more than a pipe holds to
 * either is never blocked, and the exit code is read after them. A command that cannot be run, or whose exit cannot be
 * observed (a signal ended it), fails with the lint run's failure.
 */
const runLint = Effect.fn('runLint')(
  function* (directory: string, name: string) {
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const handle = yield* childProcessSpawner.spawn(
      ChildProcess.make('npx', ['effect-tsgo', '--tsrs-lint', 'vp', 'lint', '--format', 'json'], {
        cwd: directory,
        forceKillAfter: SHUTDOWN_GRACE,
        stdin: 'ignore',
      }),
    );

    const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
      concurrency: 'unbounded',
    });

    // Printed whole in one call, so the runs that overlap never mix their lines, and before the exit is read, so a run a
    // signal ended still shows what it wrote.
    if (stderr !== '') {
      yield* Console.error(`--- standard error of ${name} ---\n${stderr}`);
    }

    const exitCode = yield* handle.exitCode;

    return {
      exitCode,
      stdout,
    };
  },
  Effect.scoped,
  (effect, _directory, name) => {
    return Effect.mapError(effect, (cause) => {
      return runFailed(name, 'the tool could not be started, or its output or exit could not be read', cause);
    });
  },
);

/**
 * Lints one package with its own configuration and returns what the rule reported, one line each. The package's
 * exemptions (`HOUSE_RULE_EXEMPTIONS`, `FILE_EXEMPTIONS` and its own) apply as they do in `npm run lint`, so a hit is a
 * file the rule really checks. The rule has to be enabled in the configuration, as every house rule is. The report comes on standard output; both outputs are read to their end at once, so a tool that
 * writes much to either is never blocked, and standard error is printed whole, under a header naming the package, once
 * both outputs end and before the exit is read, so the runs that overlap never mix their lines.
 * Exit code 1 is no failure, since Oxlint exits with it when it reports errors; any code other than 0 and 1, or a signal,
 * fails the run, after the tool's standard error is printed.
 */
const reportsOf = Effect.fn('reportsOf')(function* (directory: string, code: string) {
  const path = yield* Path.Path;
  const name = path.basename(directory);

  yield* Console.error(`linting ${name}...`);

  const { exitCode, stdout: output } = yield* runLint(directory, name);

  if (exitCode !== 0 && exitCode !== 1) {
    return yield* runFailed(name, `the tool exited with code ${exitCode} (its standard error is above)`, `exit code ${exitCode}`);
  }

  const report = yield* Effect.mapError(decodeReport(output), (cause) => {
    return runFailed(name, `its report did not decode; standard output:\n${output}`, cause);
  });

  const lines = Array.filterMap(report.diagnostics, (diagnostic) => {
    if (diagnostic.code !== code) {
      return Result.failVoid;
    }

    return Result.succeed(`${path.join(name, diagnostic.filename)}:${positionOf(diagnostic.labels)} ${diagnostic.message}`);
  });

  yield* Console.error(`linted ${name}: ${lines.length} report(s)`);

  return lines;
});

/**
 * What the command line asks for: the rule (`no-throw` or `studio/no-throw`) and, optionally, the packages by directory
 * name (`site ui`).
 */
const request = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;

  return yield* Option.match(Array.head(args), {
    onNone: () => {
      return Effect.fail(
        RuleNotNamed.make({
          message: 'Name the rule to run. In packages/oxlint-config: `npm run lint:rule -- <rule> [package...]`, for example `npm run lint:rule -- no-throw`.',
        }),
      );
    },
    onSome: (name) => {
      return Effect.succeed({
        name,
        only: Array.drop(args, 1),
      });
    },
  });
});

/**
 * Runs one house rule over the packages of the workspace with the real exemptions applied and prints the files it
 * reports, every package unless the command line names some. Every package is linted in full and only the diagnostics
 * of the named rule are kept, since Oxlint's command line cannot switch a plugin rule on alone.
 */
const lintRule = Effect.gen(function* () {
  const path = yield* Path.Path;
  const { name, only } = yield* request;
  const all = yield* lintedPackages(path.join(import.meta.dirname, '..', '..', '..'));

  const chosen = Array.filter(all, (directory) => {
    return Array.isReadonlyArrayEmpty(only) || Array.contains(only, path.basename(directory));
  });

  yield* Console.error(`linting ${chosen.length} package(s) for ${diagnosticCode(name)}, ${PACKAGE_CONCURRENCY} at a time`);

  const hits = yield* Effect.forEach(
    chosen,
    (directory) => {
      return reportsOf(directory, diagnosticCode(name));
    },
    {
      concurrency: PACKAGE_CONCURRENCY,
    },
  );

  const lines = Array.flatten(hits);

  yield* Console.log(`${lines.length} report(s) of ${diagnosticCode(name)}`);
  yield* Effect.forEach(
    lines,
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

lintRule.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
