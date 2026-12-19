import { Array, Console, Effect, Function, Option } from 'effect';
import { Argument, Command } from 'effect/cli';

import { unknownPackages } from '../src/shared/lib/lint-fix-request.ts';
import { refuseUnparsable } from '../src/shared/lib/package-lint.ts';
import { PackageNotNamed } from './lint-request-failures.ts';
import { checkExit, type LintedPackage, lintedPackages, PACKAGE_CONCURRENCY, runLint, runTool } from './lint-run.ts';

/**
 * How many fix passes a package gets at most. A fix can orphan an import or unlock another rule's fix, which only the
 * next pass applies; the passes stop earlier once one leaves the report as the one before it.
 */
const MAX_PASSES = 6;

/**
 * How many times the fix passes and the formatter run in turn: a comment the formatter rewraps, or a line it joins, can
 * make a fix possible that the passes before it could not apply, and a fix leaves its output unformatted again.
 */
const FIX_FORMAT_ROUNDS = 2;

/**
 * The rules whose fixes the passes leave out, each turned off (`-A`) in the passes and reported by the last run for the
 * person to repair by hand. `effecttsgo/yield-in-call-argument` names the binding of every `yield*` it lifts out of a
 * call after the yielded value, so two such calls in one block yield two declarations of one name, which do not compile
 * and stop the passes on a type error (#1057). `effecttsgo/missing-effect-error` wraps an effect whose error type is
 * narrower than it yields in `Effect.catch(…, () => Effect.dieMessage('TODO: catch not implemented'))`, a stub that
 * does not type-check (#1117).
 */
const FIXES_LEFT_TO_HAND: readonly string[] = ['effecttsgo/yield-in-call-argument', 'effecttsgo/missing-effect-error'];

/**
 * The options that turn the rules of {@link FIXES_LEFT_TO_HAND} off for a fix pass.
 */
const HAND_FIX_OPTIONS = Array.flatMap(FIXES_LEFT_TO_HAND, (rule) => {
  return ['-A', rule];
});

/**
 * What the fix passes of one package left: the last pass's report, and whether it stopped changing.
 */
interface FixState {
  readonly settled: boolean;
  readonly stdout: string;
}

/**
 * One fix pass over a whole package, since several fixes are skipped without a path, applying the fixes and the
 * suggestions, which is what drops an import another fix orphaned. The pass settles the state when its report equals
 * the one before: no fix changed a file, so none moved a line.
 */
const fixPass = Effect.fnUntraced(function* (directory: string, name: string, state: FixState) {
  const { exitCode, stdout } = yield* runLint(directory, name, ['--fix', '--fix-suggestions', ...HAND_FIX_OPTIONS, '.']);

  yield* checkExit(name, 'the lint run', exitCode);

  const next: FixState = {
    settled: stdout === state.stdout,
    stdout,
  };

  return next;
});

/**
 * Applies every fix of one package, up to {@link MAX_PASSES} passes, until a pass leaves the report as the one before
 * it.
 */
const fixPasses = Effect.fn('fixPasses')(function* (directory: string, name: string) {
  const initial: FixState = {
    settled: false,
    stdout: '',
  };

  return yield* Effect.reduce(Array.range(1, MAX_PASSES), Function.constant(initial), (state) => {
    if (state.settled) {
      return Effect.succeed(state);
    }

    return fixPass(directory, name, state);
  });
});

/**
 * Runs the fix passes and the formatter in turn, {@link FIX_FORMAT_ROUNDS} times, the formatter always last so the
 * output is formatted.
 */
export const fixAndFormat = <Failure, Context>(fix: Effect.Effect<unknown, Failure, Context>, format: Effect.Effect<unknown, Failure, Context>) => {
  return Effect.forEach(
    Array.range(1, FIX_FORMAT_ROUNDS),
    () => {
      return Effect.andThen(fix, format);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Fixes one package, unless Oxlint cannot parse one of its files ({@link refuseUnparsable}): every fix, repeated until
 * it settles, then the formatter over the result, then the fixes and the formatter once more (`fixAndFormat`), so the
 * output has no stray line breaks and no fix is left that the formatting made possible, then one lint run with every
 * rule on. Returns what that run still reports, the rules whose fixes are left to hand included, when it reports
 * anything.
 */
const fixPackage = Effect.fn('fixPackage')(function* ({ directory, folder, name }: LintedPackage) {
  yield* Console.error(`fixing ${name}...`);

  const precheck = yield* runLint(directory, name, ['-f', 'json', '.']);

  yield* refuseUnparsable(name, folder, precheck.stdout);

  yield* fixAndFormat(
    fixPasses(directory, name),
    Effect.gen(function* () {
      const formatted = yield* runTool(directory, name, ['vp', 'fmt']);

      yield* checkExit(name, 'the formatter', formatted.exitCode);
    }),
  );

  const { exitCode, stdout } = yield* runLint(directory, name, ['.']);

  yield* checkExit(name, 'the lint run', exitCode);

  yield* Console.error(`fixed ${name}`);

  return {
    name,
    remaining: exitCode === 1 ? Option.some(stdout) : Option.none<string>(),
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
 * Applies every lint fix and formats the result, in one run, over the packages of the workspace the command line names
 * (all of them without one), then prints what no fix could repair, for the person to edit by hand.
 */
const lintFix = Effect.fn('lintFix')(function* (only: readonly string[]) {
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
});

/**
 * The `lint:fix` command line: the packages to fix as variadic arguments, none for every package, whose `--help` is the
 * usage.
 */
export const lintFixCommand = Command.make(
  'lint:fix',
  {
    packages: Argument.String('package').pipe(Argument.withDescription('A package to fix, by package name (`@microeinhundert/effect-kit`); every package is fixed when none is named'), Argument.variadic()),
  },
  ({ packages }) => {
    return lintFix(packages);
  },
).pipe(
  Command.withDescription('Applies every lint fix and formats the result, in one run, over the workspace packages it names (all of them without a name), then prints what no fix could repair.'),
  Command.withExamples([
    {
      command: 'npm run lint:fix -- @microeinhundert/effect-kit',
      description: 'Fix one package',
    },
    {
      command: 'npm run lint:fix',
      description: 'Fix every package',
    },
  ]),
);
