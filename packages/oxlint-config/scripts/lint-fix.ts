import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Array, Console, Effect, Function, Option, Path, Stdio } from 'effect';

import { lintedPackages, PACKAGE_CONCURRENCY, runFailed, runLint, runTool } from './lint-run.ts';

/**
 * How many fix passes a package gets at most. A fix can orphan an import or unlock another rule's fix, which only the
 * next pass applies; the passes stop earlier once one leaves the report as the one before it.
 */
const MAX_PASSES = 6;

/**
 * Fails the run of a package unless the tool ended with one of the exit codes it uses: 0 and, since Oxlint exits with it
 * when it still reports errors, 1.
 */
const checkExit = (name: string, tool: string, exitCode: number) => {
  if (exitCode === 0 || exitCode === 1) {
    return Effect.void;
  }

  return runFailed(name, `${tool} exited with code ${exitCode} (its standard error is above)`, `exit code ${exitCode}`);
};

/**
 * What the fix passes of one package left: the last pass's exit code and report, and whether the report stopped changing.
 */
interface FixState {
  readonly exitCode: number;
  readonly settled: boolean;
  readonly stdout: string;
}

/**
 * One fix pass over a whole package, since several fixes are skipped without a path, applying the fixes and the
 * suggestions, which is what drops an import another fix orphaned. The pass settles the state when its report equals the
 * one before: no fix changed a file, so none moved a line.
 */
const fixPass = Effect.fnUntraced(function* (directory: string, name: string, state: FixState) {
  const { exitCode, stdout } = yield* runLint(directory, name, ['--fix', '--fix-suggestions', '.']);

  yield* checkExit(name, 'the lint run', exitCode);

  const next: FixState = {
    exitCode,
    settled: stdout === state.stdout,
    stdout,
  };

  return next;
});

/**
 * Applies every fix of one package, up to {@link MAX_PASSES} passes, until a pass leaves the report as the one before it.
 */
const fixPasses = Effect.fn('fixPasses')(function* (directory: string, name: string) {
  const initial: FixState = {
    exitCode: 0,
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
 * Fixes one package: every fix, repeated until it settles, then the formatter over the result, so the output has no stray
 * line breaks. Returns what the last lint pass still reports, when it reports anything.
 */
const fixPackage = Effect.fn('fixPackage')(function* (directory: string) {
  const path = yield* Path.Path;
  const name = path.basename(directory);

  yield* Console.error(`fixing ${name}...`);

  const { exitCode, stdout } = yield* fixPasses(directory, name);

  const formatted = yield* runTool(directory, name, ['vp', 'fmt']);

  yield* checkExit(name, 'the formatter', formatted.exitCode);

  yield* Console.error(`fixed ${name}`);

  return {
    name,
    remaining: exitCode === 1 ? Option.some(stdout) : Option.none<string>(),
  };
});

/**
 * The packages named on the command line by directory name (`site ui`), every package of the workspace when none is named.
 */
const chosenPackages = Effect.gen(function* () {
  const path = yield* Path.Path;
  const stdio = yield* Stdio.Stdio;
  const only = yield* stdio.args;
  const all = yield* lintedPackages(path.join(import.meta.dirname, '..', '..', '..'));

  return Array.filter(all, (directory) => {
    return Array.isReadonlyArrayEmpty(only) || Array.contains(only, path.basename(directory));
  });
});

/**
 * Applies every lint fix and formats the result, in one run, over the packages of the workspace the command line names
 * (all of them without one), then prints what no fix could repair, for the person to edit by hand.
 */
const lintFix = Effect.gen(function* () {
  const chosen = yield* chosenPackages;

  yield* Console.error(`fixing ${chosen.length} package(s), ${PACKAGE_CONCURRENCY} at a time`);

  const fixed = yield* Effect.forEach(chosen, fixPackage, {
    concurrency: PACKAGE_CONCURRENCY,
  });

  yield* Effect.forEach(
    fixed,
    ({ name, remaining }) => {
      return Option.match(remaining, {
        onNone: () => {
          return Effect.void;
        },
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

lintFix.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
