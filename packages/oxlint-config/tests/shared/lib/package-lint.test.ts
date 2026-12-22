import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, Match, Option, pipe, Predicate, Record, Result, Runtime, String } from 'effect';
import type { ChildProcess } from 'effect/process';
import { TestConsole } from 'effect/testing';

import type { LintRunFailed } from '#src/shared/lib/lint-run-failures.ts';
import { fixRefused, LINT_PASSED, lintFailed, refuseUnparsable } from '#src/shared/lib/package-lint.ts';
import { unresolvedNamesNotice } from '#src/shared/lib/unresolved-names.ts';
import { CLEAN_REPORT, commandLine, lintEndingWith, lintPrinting } from '#tests/helpers/package-lint-runs.ts';

/**
 * A function that reads one option of a command, or nothing for a pipeline of commands.
 */
const optionOf = (option: 'cwd' | 'stderr') => {
  return (command: ChildProcess.Command): string | undefined => {
    return Match.value(command).pipe(
      Match.tag('StandardCommand', (standard) => {
        const value: unknown = standard.options[option];

        return Option.getOrUndefined(Option.liftPredicate(value, Predicate.isString));
      }),
      Match.orElse(Function.constant(undefined)),
    );
  };
};

/**
 * The value a command sets for the given environment variable, or nothing for a command that does not set it.
 */
const environmentOf = (name: string) => {
  return (command: ChildProcess.Command): string | undefined => {
    return Match.value(command).pipe(
      Match.tag('StandardCommand', (standard) => {
        return pipe(standard.options.env ?? {}, Record.get(name), Option.filter(Predicate.isString), Option.getOrUndefined);
      }),
      Match.orElse(Function.constant(undefined)),
    );
  };
};

/**
 * The report of a file with a syntax error: a diagnostic with no rule.
 */
const UNPARSABLE_REPORT = '{ "diagnostics": [{ "message": "Expected `)`", "severity": "error", "filename": "src/a.ts", "labels": [{ "span": { "offset": 1, "length": 1, "line": 21, "column": 4 } }] }] }';

/**
 * A report in Oxlint's compact format that holds a name TypeScript cannot resolve and a type-aware report that follows
 * from it.
 */
const UNRESOLVED_REPORT = "src/a.ts:5:12: error typescript(TS2304): Cannot find name 'Effect'.\nsrc/a.ts:5:12: error typescript(no-unsafe-call): Unsafe call of a(n) `error` type typed value.\n";

/**
 * The outcome of the guard `lint:fix` shares over the given output of a package `pkg` in `packages/pkg`.
 */
const refusal = (output: string) => {
  return Effect.result(refuseUnparsable('pkg', 'packages/pkg', output));
};

/**
 * Asserts that the outcome failed with a message of the lint run of the package `pkg` that holds the given text.
 */
const assertFailedNaming = (outcome: Result.Result<void, LintRunFailed>, text: string) => {
  const message = Option.map(Result.getFailure(outcome), ({ message: printed }) => {
    return printed;
  });

  assert.deepStrictEqual(Option.map(message, String.startsWith('The lint run of pkg failed: ')), Option.some(true));
  assert.deepStrictEqual(Option.map(message, String.includes(text)), Option.some(true));
};

describe('runPackageLint', () => {
  it.effect('runs Oxlint through the effect-tsgo wrapper with the given arguments', () => {
    return Effect.gen(function* () {
      const { commands } = yield* lintEndingWith(0, ['src/a.ts'], '');

      assert.deepStrictEqual(Array.map(commands, commandLine), [['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', 'src/a.ts']]);
    });
  });

  it.effect('prints the one-line summary when the lint passes', () => {
    return Effect.gen(function* () {
      const { lines, outcome } = yield* lintEndingWith(0, [], '');

      assert.strictEqual(outcome._tag, 'Success');
      assert.deepStrictEqual(lines, [LINT_PASSED]);
    });
  });

  it.effect('prints the failure line to standard error and fails with the exit code when the lint reports problems', () => {
    return Effect.gen(function* () {
      const { lines, outcome } = yield* lintEndingWith(2, [], '');
      const errorLines = yield* TestConsole.errorLines;

      const failure = Result.getFailure(outcome);

      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(errorLines, [lintFailed(2)]);
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorExitCode), Option.some(2));
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorReported), Option.some(false));
    });
  });

  it.effect('writes the report of Oxlint to standard output unchanged', () => {
    return Effect.gen(function* () {
      const { printed } = yield* lintEndingWith(1, [], UNRESOLVED_REPORT);

      assert.strictEqual(printed, UNRESOLVED_REPORT);
    });
  });

  it.effect('names the names TypeScript cannot resolve after the report, before the failure line, as the cause to fix first', () => {
    return Effect.gen(function* () {
      yield* lintEndingWith(1, [], UNRESOLVED_REPORT);
      const errorLines = yield* TestConsole.errorLines;

      assert.deepStrictEqual(errorLines, [unresolvedNamesNotice(["src/a.ts:5:12: typescript(TS2304): Cannot find name 'Effect'."]), lintFailed(1)]);
    });
  });

  it.effect('asks Oxlint for colours only when its own standard output is a terminal, since Oxlint now writes to a pipe', () => {
    return Effect.gen(function* () {
      const piped = yield* lintEndingWith(0, [], '');

      const terminal = yield* lintPrinting(0, [], {
        outputs: [''],
        terminal: true,
      });

      assert.deepStrictEqual(Array.map([...piped.commands, ...terminal.commands], environmentOf('FORCE_COLOR')), [undefined, '1']);
    });
  });

  it.effect('refuses to fix when the report holds a diagnostic without a rule, a file Oxlint could not parse', () => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintEndingWith(1, ['--fix', '--fix-suggestions', 'src/a.ts'], UNPARSABLE_REPORT);
      const errorLines = yield* TestConsole.errorLines;

      assert.strictEqual(commands.length, 1);
      assert.strictEqual(outcome._tag, 'Failure');
      const failure = Result.getFailure(outcome);

      assert.deepStrictEqual(errorLines, [fixRefused(['src/a.ts:21:4'])]);
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorExitCode), Option.some(1));
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorReported), Option.some(false));
    });
  });

  it.effect('refuses to fix, with the exit code 1 and the undecodable output in its message, when the pre-check prints no report', () => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintEndingWith(1, ['--fix', 'src/a.ts'], 'Failed to load configuration file');
      const errorLines = yield* TestConsole.errorLines;
      const failure = Result.getFailure(outcome);

      assert.strictEqual(commands.length, 1);
      assert.strictEqual(outcome._tag, 'Failure');
      assert.strictEqual(errorLines.length, 1);
      assert.include(errorLines[0], 'Failed to load configuration file');
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorExitCode), Option.some(1));
    });
  });

  it.effect('lets the pre-check print its standard error, so the reason it printed no report stays visible', () => {
    return Effect.gen(function* () {
      const { commands } = yield* lintEndingWith(0, ['--fix', 'src/a.ts'], CLEAN_REPORT);

      assert.deepStrictEqual(Array.map(commands, optionOf('stderr')), ['inherit', 'inherit', 'inherit']);
    });
  });

  describe('the guard lint:fix shares, refuseUnparsable', () => {
    it.effect('passes a package whose files parse', () => {
      return Effect.gen(function* () {
        const outcome = yield* refusal(CLEAN_REPORT);

        assert.strictEqual(outcome._tag, 'Success');
      });
    });

    it.effect('fails naming the package and the file Oxlint could not parse, with its folder from the repository root', () => {
      return Effect.gen(function* () {
        const outcome = yield* refusal(UNPARSABLE_REPORT);

        assertFailedNaming(outcome, 'packages/pkg/src/a.ts:21:4');
      });
    });

    it.effect('fails naming the package, with the undecodable output, when the pre-check prints no report', () => {
      return Effect.gen(function* () {
        const outcome = yield* refusal('Failed to load configuration file');

        assertFailedNaming(outcome, 'Failed to load configuration file');
      });
    });
  });
});
