import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Array, Console, Effect, Option, Path, Record, Stdio } from 'effect';

import studioPlugin from '../src/app/studio-plugin.ts';
import { readHits } from '../src/shared/lib/lint-report.ts';
import { lintRuleRequest, unknownCodes } from '../src/shared/lib/lint-rule-request.ts';
import { RuleNotNamed } from './lint-rule-failures.ts';
import { checkExit, lintedPackages, PACKAGE_CONCURRENCY, runLint } from './lint-run.ts';

/**
 * Lints one package with its own configuration and returns what each rule reported, by the rule's code. The package's
 * exemptions (`HOUSE_RULE_EXEMPTIONS`, `FILE_EXEMPTIONS` and its own) apply as they do in `npm run lint`, so a hit is a
 * file the rule really checks. The rule has to be enabled in the configuration, as every house rule is. The report comes on standard output; both outputs are read to their end at once, so a tool that
 * writes much to either is never blocked, and standard error is printed whole, under a header naming the package, once
 * both outputs end and before the exit is read, so the runs that overlap never mix their lines.
 * Exit code 1 is no failure, since Oxlint exits with it when it reports errors; any code other than 0 and 1, or a signal,
 * fails the run, after the tool's standard error is printed.
 */
const reportsOf = Effect.fn('reportsOf')(function* (directory: string, codes: readonly string[]) {
  const path = yield* Path.Path;
  const name = path.basename(directory);

  yield* Console.error(`linting ${name}...`);

  const { exitCode, stdout: output } = yield* runLint(directory, name, ['--format', 'json']);

  yield* checkExit(name, 'the lint run', exitCode);

  const hits = yield* readHits(name, output, codes);

  yield* Console.error(`linted ${name}: ${Array.flatten(Record.values(hits)).length} report(s)`);

  return hits;
});

/**
 * What the command line asks for: the rules (`no-throw` or `studio/no-throw`), and the packages by directory name
 * (`site ui`) among them, of the given linted packages. It fails when it names no rule, or a rule the plugin does not
 * have (a misspelled rule or package).
 */
const request = Effect.fn('request')(function* (packageNames: readonly string[]) {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;
  const asked = lintRuleRequest(args, packageNames);
  const unknown = unknownCodes(asked, Record.keys(studioPlugin.rules));

  if (Array.isReadonlyArrayEmpty(asked.codes)) {
    return yield* RuleNotNamed.make({
      message: 'Name the rules to run. In packages/oxlint-config: `npm run lint:rule -- <rule...> [package...]`, for example `npm run lint:rule -- no-throw no-loops site`.',
    });
  }

  if (Array.isReadonlyArrayNonEmpty(unknown)) {
    return yield* RuleNotNamed.make({
      message: `No rule of the studio plugin and no linted package is named ${Array.join(unknown, ', ')}. Packages are named by directory (${Array.join(packageNames, ' ')}).`,
    });
  }

  return asked;
});

/**
 * Prints the reports of one rule: a count, then one line each.
 */
const printReports = Effect.fn('printReports')(function* (code: string, lines: readonly string[]) {
  yield* Console.log(`${lines.length} report(s) of ${code}`);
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

/**
 * The reports of one linted package, by the code of the rule that reported them.
 */
type PackageReports = { readonly [Code in string]: readonly string[] };

/**
 * The reports of one rule over all linted packages, from each package's reports by rule.
 */
const reportsOfRule = (code: string, perPackage: readonly PackageReports[]): readonly string[] => {
  return Array.flatMap(perPackage, (hits) => {
    return Option.getOrElse(Record.get(hits, code), Array.empty<string>);
  });
};

/**
 * The rules and packages the command line asks for, and the directories of the packages to lint: those it names, or
 * every linted package of the workspace.
 */
const chosenPackages = Effect.gen(function* () {
  const path = yield* Path.Path;
  const all = yield* lintedPackages(path.join(import.meta.dirname, '..', '..', '..'));

  const asked = yield* request(
    Array.map(all, (directory) => {
      return path.basename(directory);
    }),
  );

  const chosen = Array.filter(all, (directory) => {
    return Array.isReadonlyArrayEmpty(asked.packages) || Array.contains(asked.packages, path.basename(directory));
  });

  return {
    asked,
    chosen,
  };
});

/**
 * Runs house rules over the packages of the workspace with the real exemptions applied and prints the files each
 * reports, every package unless the command line names some. Every package is linted in full once, whatever the number
 * of rules, and only the diagnostics of the named rules are kept, since Oxlint's command line cannot switch a plugin
 * rule on alone.
 */
const lintRule = Effect.gen(function* () {
  const { asked, chosen } = yield* chosenPackages;

  yield* Console.error(`linting ${chosen.length} package(s) for ${Array.join(asked.codes, ', ')}, ${PACKAGE_CONCURRENCY} at a time`);

  const perPackage = yield* Effect.forEach(
    chosen,
    (directory) => {
      return reportsOf(directory, asked.codes);
    },
    {
      concurrency: PACKAGE_CONCURRENCY,
    },
  );

  yield* Effect.forEach(
    asked.codes,
    (code) => {
      return printReports(code, reportsOfRule(code, perPackage));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

lintRule.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
