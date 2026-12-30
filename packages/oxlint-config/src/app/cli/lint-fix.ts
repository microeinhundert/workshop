import { Array, Console, Effect, Function, Option } from 'effect';

import { fixAndFormat, fixesUnsettled, type FixState, settledPasses } from '../../features/lint-runs/lib/fix-passes.ts';
import { unknownPackages } from '../../features/lint-runs/lib/lint-fix-request.ts';
import { lintRunMessage } from '../../features/lint-runs/lib/lint-report.ts';
import { refuseUnparsable } from '../../features/lint-runs/lib/package-lint.ts';
import { PackageNotNamed, ProblemsLeft } from './lint-fix-failures.ts';
import { checkExit, type LintedPackage, lintedPackages, PACKAGE_CONCURRENCY, runLint, runTool } from './lint-run.ts';

/**
 * The rules whose fixes the passes leave out, each turned off (`-A`) in the passes and reported by the last run for
 * the person to repair by hand. `effecttsgo/yield-in-call-argument` names the binding of every `yield*` it lifts out
 * of a call after the yielded value, so two such calls in one block yield two declarations of one name, which do not
 * compile and stop the passes on a type error (#1057). `effecttsgo/missing-effect-error` wraps an effect whose error
 * type is narrower than it yields in `Effect.catch(…, () => Effect.dieMessage('TODO: catch not implemented'))`, a
 * stub that does not type-check (#1117).
 */
const FIXES_LEFT_TO_HAND: readonly string[] = ['effecttsgo/yield-in-call-argument', 'effecttsgo/missing-effect-error'];

/**
 * The options that turn the rules of {@link FIXES_LEFT_TO_HAND} off for a fix pass.
 */
const HAND_FIX_OPTIONS = Array.flatMap(FIXES_LEFT_TO_HAND, (rule) => {
  return ['-A', rule];
});

/**
 * One lint of a whole package, since several fixes are skipped without a path, with the rules whose fixes are left to
 * hand off and the given options: the report it printed, as JSON.
 */
const passReport = Effect.fnUntraced(function* (directory: string, name: string, options: readonly string[]) {
  const { exitCode, stdout } = yield* runLint(directory, name, ['-f', 'json', ...options, ...HAND_FIX_OPTIONS, '.']);

  yield* checkExit(name, 'the lint run', exitCode);

  return stdout;
});

/**
 * Applies every fix of one package, and every suggestion, which is what drops an import another fix orphaned, until a
 * pass changes nothing ({@link settledPasses}). The lint that looks for files that do not parse runs with every rule
 * on, so its report is not the one the first pass is compared with.
 */
const fixPasses = Effect.fn('fixPasses')((directory: string, name: string) => {
  return settledPasses(
    {
      describe: (detail) => {
        return lintRunMessage(name, detail);
      },
      fix: passReport(directory, name, ['--fix', '--fix-suggestions']),
      lint: passReport(directory, name, []),
    },
    Option.none(),
  );
});

/**
 * Whether the last round of fixes settled, said on standard error where its last pass still changed the package. A
 * round before it does not count: the one after it goes on from what it left.
 */
const reportSettled = Effect.fnUntraced(function* (name: string, rounds: readonly FixState[]) {
  const unsettled = Option.filter(Array.last(rounds), ({ settled }) => {
    return !settled;
  });

  if (Option.isSome(unsettled)) {
    yield* Console.error(`${name}: ${fixesUnsettled(Option.some(unsettled.value.problems.length))}`);
  }

  return Option.isNone(unsettled);
});

/**
 * Fixes one package, unless Oxlint cannot parse one of its files ({@link refuseUnparsable}): every fix,
 * repeated until it settles, then the formatter over the result, then the fixes and the formatter once
 * more (`fixAndFormat`), so the output has no stray line breaks and no fix is left that the formatting
 * made possible, then one lint run with every rule on. Returns what that run still reports, the rules
 * whose fixes are left to hand included, when it reports anything, and whether the fixes settled.
 */
const fixPackage = Effect.fn('fixPackage')(function* ({ directory, folder, name }: LintedPackage) {
  yield* Console.error(`fixing ${name}...`);

  const precheck = yield* runLint(directory, name, ['-f', 'json', '.']);

  yield* refuseUnparsable(name, folder, precheck.stdout);

  const rounds = yield* fixAndFormat(
    fixPasses(directory, name),
    Effect.gen(function* () {
      const formatted = yield* runTool(directory, name, ['vp', 'fmt']);

      yield* checkExit(name, 'the formatter', formatted.exitCode);
    }),
  );

  const settled = yield* reportSettled(name, rounds);
  const { exitCode, stdout } = yield* runLint(directory, name, ['.']);

  yield* checkExit(name, 'the lint run', exitCode);

  yield* Console.error(`fixed ${name}`);

  return {
    name,
    remaining: exitCode === 1 ? Option.some(stdout) : Option.none<string>(),
    settled,
  };
});

/**
 * The packages named on the command line by package name (`@microeinhundert/effect-kit @microeinhundert/test-kit`),
 * every package of the workspace when none is named. It fails on a name that is no package's name (a folder name such
 * as `oxlint-config`), which would select nothing and fix 0 packages.
 */
const chosenPackages = Effect.fn('chosenPackages')(function* (only: readonly string[]) {
  const all = yield* lintedPackages();

  const packageNames = Array.map(all, ({ name }) => {
    return name;
  });

  const unknown = unknownPackages(only, packageNames);

  if (Array.isReadonlyArrayNonEmpty(unknown)) {
    return yield* PackageNotNamed.make({
      message: `No linted package is named ${Array.join(unknown, ', ')}. Packages are named by package name (${Array.join(packageNames, ' ')}).`,
    });
  }

  return Array.filter(all, ({ name }) => {
    return Array.isReadonlyArrayEmpty(only) || Array.contains(only, name);
  });
});

/**
 * What the fixes of one package left.
 */
interface FixedPackage {
  readonly name: string;
  readonly remaining: Option.Option<string>;
  readonly settled: boolean;
}

/**
 * Fails when a package still has problems or its fixes did not settle, naming each.
 */
const checkFinished = Effect.fnUntraced(function* (fixed: readonly FixedPackage[]) {
  const unfinished = Array.flatMap(fixed, ({ name, remaining, settled }) => {
    if (Option.isNone(remaining) && settled) {
      return [];
    }

    return [name];
  });

  if (Array.isReadonlyArrayNonEmpty(unfinished)) {
    return yield* ProblemsLeft.make({
      message: `The fixes left something to repair by hand, printed above, in ${Array.join(unfinished, ', ')}.`,
    });
  }
});

/**
 * Applies every lint fix and formats the result, in one run, over the packages of the workspace the command line names
 * (all of them without one), then prints what no fix could repair, for the person to edit by hand, and fails when it
 * printed anything or the fixes of a package did not settle, so that the exit code tells a clean run from another.
 */
export const lintFix = Effect.fn('lintFix')(function* (only: readonly string[]) {
  const chosen = yield* chosenPackages(only);

  yield* Console.error(`fixing ${chosen.length} package(s), ${PACKAGE_CONCURRENCY} at a time`);

  const fixed = yield* Effect.forEach(chosen, fixPackage, {
    concurrency: PACKAGE_CONCURRENCY,
  });

  yield* Effect.forEach(
    fixed,
    ({ name, remaining }) => {
      return Option.match(remaining, {
        onNone: Function.constant(Effect.void),
        onSome: (report) => {
          return Console.log(`--- still reported in ${name} ---\n${report}`);
        },
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* checkFinished(fixed);
});
