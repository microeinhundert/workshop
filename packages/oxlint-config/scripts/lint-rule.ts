import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Array, Console, Effect, Option, Path, pipe, Stdio, String } from 'effect';

import { readHits } from '../src/shared/lib/lint-report.ts';
import { RuleNotNamed } from './lint-rule-failures.ts';
import { lintedPackages, PACKAGE_CONCURRENCY, runFailed, runLint } from './lint-run.ts';

/**
 * The diagnostic code of the rule the command line names, as the report reads it (`studio(no-throw)`): `no-throw` and
 * `studio/no-throw` name the same rule.
 */
const diagnosticCode = (name: string): string => {
  return `studio(${pipe(name, String.replace('studio/', ''))})`;
};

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

  const { exitCode, stdout: output } = yield* runLint(directory, name, ['--format', 'json']);

  if (exitCode !== 0 && exitCode !== 1) {
    return yield* runFailed(name, `the tool exited with code ${exitCode} (its standard error is above)`, `exit code ${exitCode}`);
  }

  const lines = yield* readHits(name, output, code);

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
