import { Array, Function, Match, Option, pipe, Record } from 'effect';

import { takeCallString } from '#src/features/invocation/model/call-strings.ts';
import { takePrefix } from '#src/features/invocation/model/prefix-wrappers.ts';
import { takeWrapper, type Unwrapped, unwrappedNothing } from '#src/features/invocation/model/unwrapped.ts';
import { programName } from '#src/features/invocation/model/word-value.ts';
import { optionCount, SHELL_OPTIONS } from '#src/features/invocation/model/wrapper-options.ts';
import { type Meter, spend, unboundedMeter } from '#src/features/syntax/model/work-meter.ts';

/**
 * The shells whose `-c` runs a script given as a string and that read their script from their input without one.
 */
export const SHELLS: readonly string[] = ['sh', 'bash', 'zsh', 'dash', 'ksh', 'ash', 'mksh'];

/**
 * A cluster of a shell's short options that holds `c`: `-c`, `-lc`, `-ic`.
 */
const COMMAND_OPTION = /^-[A-Za-z]*c[A-Za-z]*$/u;

/**
 * The program an unwrapped command runs: the last segment of its first word.
 */
export const unwrappedProgram = (unwrapped: Unwrapped) => {
  return programName(Option.getOrElse(Array.head(unwrapped.argv), Function.constant('')));
};

/**
 * A shell without `-c`: one with no operand reads its script from its input, one with an operand runs a script file,
 * as it is.
 */
const unwrapShellWithoutString = (unwrapped: Unwrapped, operands: readonly string[]): Unwrapped => {
  if (Array.isReadonlyArrayEmpty(operands)) {
    return {
      ...unwrapped,
      runs: 'input',
    };
  }

  return unwrapped;
};

/**
 * A shell with its `-c` taken off, running the script its first operand holds; a shell reading its script from its
 * input; or a shell running a script file, as it is.
 */
const unwrapShell = (unwrapped: Unwrapped): Unwrapped => {
  const words = Array.drop(unwrapped.argv, 1);
  const count = optionCount(words, SHELL_OPTIONS);
  const operands = Array.drop(words, count);

  const runsString = Array.some(Array.take(words, count), (option) => {
    return COMMAND_OPTION.test(option);
  });

  if (!runsString) {
    return unwrapShellWithoutString(unwrapped, operands);
  }

  return Option.match(Array.head(operands), {
    onNone: Function.constant(unwrapped),
    onSome: (script) => {
      return takeWrapper(unwrapped, 1 + count, {
        argv: [script],
        runs: 'script',
      });
    },
  });
};

/**
 * `eval` with its words joined into the script it runs.
 */
const unwrapEval = (unwrapped: Unwrapped): Unwrapped => {
  const words = Array.drop(unwrapped.argv, 1);

  if (Array.isReadonlyArrayEmpty(words)) {
    return unwrapped;
  }

  return takeWrapper(unwrapped, 1, {
    argv: [Array.join(words, ' ')],
    runs: 'script',
  });
};

/**
 * A command whose program wraps no further command in a way `takePrefix` reads: a shell or `eval`, unwrapped, or any
 * other command, as it is.
 */
const unwrapLast = (unwrapped: Unwrapped, program: string) => {
  if (Array.contains(SHELLS, program)) {
    return unwrapShell(unwrapped);
  }

  const called = takeCallString(unwrapped);

  if (Option.isSome(called)) {
    return called.value;
  }

  return Match.value(program).pipe(
    Match.when('eval', () => {
      return unwrapEval(unwrapped);
    }),
    Match.orElse(Function.constant(unwrapped)),
  );
};

/**
 * What taking a wrapper off a command costs beside the words it leaves, each of which is copied, in the units of the
 * reading's meter.
 */
const WRAPPER_COST = 300;

/**
 * What a variable the wrappers set costs to copy to the next.
 */
const ENVIRONMENT_COST = 8;

/**
 * The command after every wrapper is taken off, one at a time from the outside in; a reading that reaches a bound
 * leaves the rest on.
 */
const unwrapFrom = (unwrapped: Unwrapped, meter: Meter): Unwrapped => {
  const program = unwrappedProgram(unwrapped);

  if (!spend(meter, WRAPPER_COST + unwrapped.argv.length + ENVIRONMENT_COST * Record.size(unwrapped.env), 'walking')) {
    return unwrapped;
  }

  return pipe(
    takePrefix(unwrapped, program),
    Option.match({
      onNone: () => {
        return unwrapLast(unwrapped, program);
      },
      onSome: (inner) => {
        return Match.value(inner.runs).pipe(
          Match.when('script', Function.constant(inner)),
          Match.whenOr('command', 'input', () => {
            return unwrapFrom(inner, meter);
          }),
          Match.exhaustive,
        );
      },
    }),
  );
};

/**
 * The command a command's words run once its wrappers (`sudo`, `env`, `timeout 5`, `xargs`, `ssh host`, `sh -c`,
 * `eval`, …) are taken off, with the wrappers, the environment and folder they set, and whether it runs as a command,
 * as a script given as a string, or as a shell reading its script from its input. The work is taken from `meter`, where
 * a reading gives one.
 */
export const unwrap = (argv: readonly string[], meter: Meter = unboundedMeter()) => {
  return unwrapFrom(unwrappedNothing(argv), meter);
};
