import { Array, Console, Duration, Effect, Option, Record } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import housePlugin from '../src/app/plugin.ts';
import { lintRunMessage, readHits } from '../src/shared/lib/lint-report.ts';
import { enabledCodes, type LintRuleRequest, lintRuleRequest, unknownCodes } from '../src/shared/lib/lint-rule-request.ts';
import { LintRunFailed } from '../src/shared/lib/lint-run-failures.ts';
import { RuleNotNamed } from './lint-request-failures.ts';
import { checkExit, type LintedPackage, lintedPackages, PACKAGE_CONCURRENCY, runLint } from './lint-run.ts';

/**
 * The step a package's lint time is rounded to: a tenth of a second tells the slow package of a sweep apart, and the
 * milliseconds and nanoseconds below it are noise.
 */
const TIME_STEP = Duration.millis(100);

/**
 * The time a package's lint took, rounded to {@link TIME_STEP} (`36s 300ms`).
 */
export const roughElapsed = (elapsed: Duration.Duration) => {
  const step = Duration.toMillis(TIME_STEP);

  return Duration.format(Duration.millis(Math.round(Duration.toMillis(elapsed) / step) * step));
};

/**
 * Lints one package with its own configuration and returns what each rule reported, by the rule's code. The package's
 * exemptions (`HOUSE_RULE_EXEMPTIONS`, `FILE_EXEMPTIONS` and its own) apply as they do in `npm run lint`, so a hit is a
 * file the rule really checks. The rule has to be enabled in the configuration, as every house rule is. The report
 * comes on standard output; both outputs are read to their end at once, so a tool that writes much to either is never
 * blocked, and standard error is printed whole, under a header naming the package, once both outputs end and before the
 * exit is read, so the runs that overlap never mix their lines. Exit code 1 is no failure, since Oxlint exits with it
 * when it reports errors; any code other than 0 and 1, or a signal, fails the run, after the tool's standard error is
 * printed.
 */
const reportsOf = Effect.fn('reportsOf')(function* (linted: LintedPackage, asked: LintRuleRequest) {
  const { directory, name } = linted;
  const { codes, progress } = asked;

  if (progress) {
    yield* Console.error(`linting ${name}...`);
  }

  const [elapsed, { exitCode, stdout: output }] = yield* Effect.timed(runLint(directory, name, ['--format', 'json']));

  yield* checkExit(name, 'the lint run', exitCode);

  const hits = yield* readHits(linted, output, codes);

  if (progress) {
    yield* Console.error(`linted ${name}: ${Array.flatten(Record.values(hits)).length} report(s) in ${roughElapsed(elapsed)}`);
  }

  return hits;
});

/**
 * What the command line asks for: the rules (`no-throw` or `house/no-throw`), and the packages by package name
 * (`@microeinhundert/effect-kit @microeinhundert/test-kit`) among them, of the given linted packages. It fails when it
 * names no rule.
 */
const request = Effect.fn('request')(function* (names: readonly string[], packageNames: readonly string[], progress: boolean) {
  const asked = lintRuleRequest(names, packageNames, progress);

  if (Array.isReadonlyArrayEmpty(asked.codes)) {
    return yield* RuleNotNamed.make({
      message: `Name the rules to run, besides the packages. Packages are named by package name (${Array.join(packageNames, ' ')}).`,
    });
  }

  return asked;
});

/**
 * The codes of the namespaced rules one package's resolved configuration turns on (`vp lint --print-config`), which
 * name a project plugin's rules only where the package loads the plugin.
 */
const enabledIn = Effect.fn('enabledIn')(function* ({ directory, name }: LintedPackage) {
  const { exitCode, stdout } = yield* runLint(directory, name, ['--print-config']);

  // Unlike a lint run, which exits 1 when it reports errors, a configuration print exits 0 or failed to load it.
  if (exitCode !== 0) {
    return yield* LintRunFailed.make({
      exitCode,
      message: lintRunMessage(name, `the configuration print exited with code ${exitCode} (its standard error is above)`),
    });
  }

  return yield* Effect.mapError(enabledCodes(stdout), (cause) => {
    return LintRunFailed.make({
      cause,
      message: lintRunMessage(name, `its printed configuration did not decode; standard output:\n${stdout}`),
    });
  });
});

/**
 * Fails when the request names a rule none of the chosen packages runs: a house rule the plugin does not have (a
 * misspelled rule or package), or a project plugin's rule (`acme/no-bare-ignore`) no chosen package's configuration
 * turns on, which would otherwise print 0 reports as if the rule found nothing; gives the chosen packages back
 * otherwise.
 */
const checkRules = Effect.fn('checkRules')(function* (asked: LintRuleRequest, chosen: readonly LintedPackage[], packageNames: readonly string[]) {
  const enabled = yield* Effect.forEach(chosen, enabledIn, {
    concurrency: PACKAGE_CONCURRENCY,
  });

  const unknown = unknownCodes(asked, Record.keys(housePlugin.rules), Array.flatten(enabled));

  if (Array.isReadonlyArrayNonEmpty(unknown)) {
    return yield* RuleNotNamed.make({
      message: `No rule of the house plugin, no rule a linted package turns on and no linted package is named ${Array.join(unknown, ', ')}. Packages are named by package name (${Array.join(packageNames, ' ')}).`,
    });
  }

  return chosen;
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
const chosenPackages = Effect.fn('chosenPackages')(function* (names: readonly string[], progress: boolean) {
  const all = yield* lintedPackages();

  const packageNames = Array.map(all, ({ name }) => {
    return name;
  });

  const asked = yield* request(names, packageNames, progress);

  const chosen = Array.filter(all, ({ name }) => {
    return Array.isReadonlyArrayEmpty(asked.packages) || Array.contains(asked.packages, name);
  });

  yield* checkRules(asked, chosen, packageNames);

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
const lintRule = Effect.fn('lintRule')(function* (names: readonly string[], progress: boolean) {
  const { asked, chosen } = yield* chosenPackages(names, progress);

  if (asked.progress) {
    yield* Console.error(`linting ${chosen.length} package(s) for ${Array.join(asked.codes, ', ')}, ${PACKAGE_CONCURRENCY} at a time`);
  }

  const perPackage = yield* Effect.forEach(
    chosen,
    (linted) => {
      return reportsOf(linted, asked);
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

/**
 * The `lint:rule` command line: the rules and packages as variadic arguments and the quiet flag, whose `--help` is the
 * usage. A run over the whole workspace takes minutes, so it prints its progress on standard error unless `--quiet`
 * silences it, and a run that prints nothing for long does not read as hung.
 */
export const lintRuleCommand = Command.make(
  'lint:rule',
  {
    names: Argument.String('rule-or-package').pipe(
      Argument.withDescription('A rule to report (`no-throw`, `house/no-throw`, or a project plugin rule such as `acme/no-bare-ignore`) or a package to lint, by package name (`@microeinhundert/effect-kit`); every package is linted when none is named'),
      Argument.variadic({
        min: 1,
      }),
    ),
    quiet: Flag.Boolean('quiet').pipe(Flag.withDescription('Print no `linting <package>...` and `linted <package>: N report(s)` line per package on standard error, only the reports'), Flag.withDefault(false)),
  },
  ({ names, quiet }) => {
    return lintRule(names, !quiet);
  },
).pipe(
  Command.withDescription('Lints the workspace packages once, whatever the number of rules, and prints only the reports of the named rules, rule by rule, each as `<path>:<line>:<column> <message>` with the rule count first.'),
  Command.withExamples([
    {
      command: 'npm run lint:rule -- no-throw no-loops @microeinhundert/effect-kit',
      description: 'Report two rules in one package',
    },
    {
      command: 'npm run lint:rule -- house/no-throw --quiet',
      description: 'Report one rule in every package, without the progress lines per package',
    },
  ]),
);
