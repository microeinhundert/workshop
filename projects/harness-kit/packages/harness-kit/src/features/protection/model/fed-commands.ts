import { type Invocation, programName, SHELLS } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Result, String } from 'effect';

import { argvTargets } from '#src/features/protection/model/argv-writes.ts';
import { type Unresolved, unresolvedWhen } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * The options of `find` that run a command on what it finds.
 */
const FIND_RUNNERS = ['-exec', '-execdir', '-ok', '-okdir'];

/**
 * The options after which a shell reads no script at all.
 */
const INFORMATION_OPTIONS = ['--help', '--version'];

/**
 * A stand-in for the arguments `xargs` or `find` give the command they run, which come from their input.
 */
const FED_ARGUMENT = 'fed';

/**
 * Whether a program run on arguments the line does not hold may write a file or run a script: one that writes the files
 * it is given, or a shell.
 */
const writesFedArguments = (program: string, args: readonly string[]) => {
  return Array.contains(SHELLS, programName(program)) || Array.isReadonlyArrayNonEmpty(argvTargets(program, [...args, FED_ARGUMENT]));
};

/**
 * Why the commands `find`'s runners run on what it finds may write it, one for each `-exec`, `-execdir`, `-ok` or
 * `-okdir` clause whose command writes the files it is given or is a shell; a clause's words run to the end of the
 * arguments, which reads past its `;` or `+` but never misses a write.
 */
const findRunnerProblems = (args: readonly string[]): readonly Unresolved[] => {
  return Array.filterMap(args, (arg, index) => {
    if (!Array.contains(FIND_RUNNERS, arg)) {
      return Result.failVoid;
    }

    return Option.match(Array.get(args, index + 1), {
      onNone: () => {
        return Result.failVoid;
      },
      onSome: (program) => {
        if (!writesFedArguments(program, Array.drop(args, index + 2))) {
          return Result.failVoid;
        }

        return Result.succeed({
          text: `find ${pipe(args, Array.drop(index), Array.take(2), Array.join(' '))}`,
          why: 'the command it runs on the files it finds may write them, which the line does not name',
        });
      },
    });
  });
};

/**
 * Why `find` writes what the line does not name: `-delete`, or a command it runs on what it finds that writes files.
 */
const findProblems = (args: readonly string[]): readonly Unresolved[] => {
  if (Array.contains(args, '-delete')) {
    return [
      {
        text: 'find -delete',
        why: 'it removes the files it finds, which the line does not name',
      },
    ];
  }

  return findRunnerProblems(args);
};

/**
 * Why a shell reads the script it runs from its input: given no script operand (or `-s`), it runs whatever reaches it,
 * which the line does not hold (`curl … | sh`, `bash < file`).
 */
const inputShellProblem = (program: string, args: readonly string[]): Option.Option<Unresolved> => {
  if (
    !Array.contains(SHELLS, programName(program)) ||
    Array.some(args, (arg) => {
      return Array.contains(INFORMATION_OPTIONS, arg);
    })
  ) {
    return Option.none();
  }

  const operands = Array.filter(args, Predicate.not(String.startsWith('-')));

  return unresolvedWhen(Array.isReadonlyArrayEmpty(operands) || Array.contains(args, '-s'), {
    text: program,
    why: 'it runs a script it reads from its input, which the line does not hold',
  });
};

/**
 * Whether an invocation runs behind `xargs`, which gives it arguments from its input.
 */
const behindXargs = ({ wrappers }: Invocation) => {
  return Array.some(wrappers, ({ argv }) => {
    return Option.exists(Array.head(argv), (first) => {
      return programName(first) === 'xargs';
    });
  });
};

/**
 * Why a program run behind `xargs` writes what the line does not hold: it writes the files its fed arguments name, or
 * runs them as a script.
 */
const fedProblem = (xargs: boolean, program: string, args: readonly string[]): Option.Option<Unresolved> => {
  return unresolvedWhen(xargs && writesFedArguments(program, args), {
    text: `xargs ${program}`,
    why: 'it runs the command on arguments it reads from its input, which the line does not hold',
  });
};

/**
 * Why the commands of an invocation write or run what the line does not hold: a shell reading its script from its
 * input, `find -delete` or a `find -exec` that writes, and, behind `xargs`, a program that writes the files its fed
 * arguments name.
 */
export const invocationProblems = (invocation: Invocation): readonly Unresolved[] => {
  const xargs = behindXargs(invocation);

  return Array.flatMap(standardCommands(invocation.command), ({ args, command: program }) => {
    const texts = Array.filter(args, Predicate.isString);

    const found = Match.value(programName(program)).pipe(
      Match.when('find', () => {
        return findProblems(texts);
      }),
      Match.orElse(Function.constant(Array.empty<Unresolved>())),
    );

    return [...Array.getSomes([fedProblem(xargs, program, texts), inputShellProblem(program, texts)]), ...found];
  });
};
