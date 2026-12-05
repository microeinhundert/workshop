import { type Invocation, isParallelSource, type Location, programName, type Wrapper } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Boolean, Function, Match, Option, pipe, Result, String } from 'effect';
import type { ChildProcess } from 'effect/process';

import { wordsRun } from '#src/features/protection/model/fed-runs.ts';
import { type InterpreterRun, interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { stringArguments } from '#src/features/protection/model/piped-input.ts';
import type { Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * The programs that give the command they run its arguments, a script path among them, from their input or their own
 * arguments: `xargs` and `parallel` (`find` with `-exec` is read apart).
 */
const ARGUMENT_SUPPLIERS: readonly string[] = ['xargs', 'parallel'];

/**
 * The options of `find` that run a command on what it finds, which the word `;`, or `+` after `{}`, ends.
 */
export const FIND_RUNNERS: readonly string[] = ['-exec', '-execdir', '-ok', '-okdir'];

/**
 * The placeholders `xargs -I` and `parallel` replace with an argument when none is set: `{}`, and for `parallel` its
 * variants (`{.}`, `{/}`, `{1}`).
 */
const DEFAULT_PLACEHOLDER = '{}';

/**
 * Whether the word at an index of a `find` runner's words ends its command: `;`, or `+` right after `{}` (a `+`
 * elsewhere is an argument).
 */
const endsRunner = (words: readonly string[], index: number) => {
  const afterPlaceholder = Option.contains(Array.get(words, index - 1), DEFAULT_PLACEHOLDER);

  return Option.exists(Array.get(words, index), (word) => {
    return Boolean.some([word === ';', afterPlaceholder && word === '+']);
  });
};

/**
 * The commands of `find`'s runners among its arguments, each as its words: those between `-exec` and the word that ends
 * it, or the end of the arguments.
 */
export const runnerCommands = (args: readonly string[]): readonly (readonly string[])[] => {
  return Array.filterMap(args, (arg, index) => {
    if (!Array.contains(FIND_RUNNERS, arg)) {
      return Result.failVoid;
    }

    const words = Array.drop(args, index + 1);

    return Result.succeed(
      Array.takeWhile(words, (_, at) => {
        return !endsRunner(words, at);
      }),
    );
  });
};

/**
 * The interpreters the commands `find` runs on what it finds run, with their arguments as the line holds them.
 */
export const findRuns = (stage: ChildProcess.StandardCommand, location: Location): readonly InterpreterRun[] => {
  if (programName(stage.command) !== 'find') {
    return [];
  }

  return Array.getSomes(
    Array.map(runnerCommands(stringArguments(stage.args, location)), (words) => {
      return wordsRun(words, stage.options.cwd ?? location.cwd);
    }),
  );
};

/**
 * An option of `xargs` or `parallel` with the string it replaces attached: `-I[]`, `--replace=[]`.
 */
const ATTACHED_REPLACE = /^(?:-I|--replace=)(.+)$/u;

/**
 * The strings a supplier's wrapper replaces with the arguments it reads: those its `-I` or `--replace` option sets.
 */
const replaceStrings = (argv: readonly string[]) => {
  return Array.getSomes(
    Array.map(argv, (word, index) => {
      return Match.value(word).pipe(
        Match.whenOr('-I', '--replace', () => {
          return Array.get(argv, index + 1);
        }),
        Match.orElse(() => {
          return pipe(
            word,
            String.match(ATTACHED_REPLACE),
            Option.flatMap((match) => {
              return Array.get(match, 1);
            }),
          );
        }),
      );
    }),
  );
};

/**
 * Whether a run names its script by a placeholder the supplier replaces, in any of the script paths it may run.
 */
const namesPlaceholder = (run: InterpreterRun, placeholders: readonly string[]) => {
  return Array.some(run.scripts, (script) => {
    return Array.some(placeholders, (placeholder) => {
      return pipe(script, String.includes(placeholder));
    });
  });
};

/**
 * The name of the program of a wrapper.
 */
const supplierName = ({ argv }: Wrapper) => {
  return pipe(Array.head(argv), Option.map(programName), Option.getOrElse(Function.constant('')));
};

/**
 * The wrappers of a command that are suppliers of arguments.
 */
const suppliersOf = (wrappers: readonly Wrapper[]) => {
  return Array.filter(wrappers, (wrapper) => {
    return Array.contains(ARGUMENT_SUPPLIERS, supplierName(wrapper));
  });
};

/**
 * Why a run behind a supplier is asked about: its script path comes from the supplier.
 */
const supplied = (supplier: string, run: InterpreterRun): Unresolved => {
  return {
    text: `${supplier} ${run.program}`,
    why: `a script path ${supplier} supplies to the interpreter, which the line does not name, so harness-kit cannot read what the interpreter would run`,
  };
};

/**
 * Whether the arguments of a run supplied by `xargs` or `parallel` take the script from the supplier: it reads its code
 * from its input (no operand), names its script by a placeholder, or `parallel` gives it its arguments after `:::`,
 * which follow the command's words, or the wrapper's own when it runs a command given as one word as a script
 * (`parallel 'node {.}.js' ::: x`).
 */
const takesScript = (run: InterpreterRun, wrapper: Wrapper, args: readonly string[]) => {
  const parallelSource = supplierName(wrapper) === 'parallel' && Array.some([...args, ...wrapper.argv], isParallelSource);

  return Boolean.some([run.stdin, namesPlaceholder(run, [DEFAULT_PLACEHOLDER, ...replaceStrings(wrapper.argv)]), parallelSource]);
};

/**
 * Why the runs of an invocation behind `xargs` or `parallel` are asked about: an interpreter with no inline code whose
 * script path the supplier gives it (`xargs -a list.txt python3`, `… | xargs -I{} python3 {}`).
 */
const suppliedRuns = ({ command, wrappers }: Invocation, location: Location): readonly Unresolved[] => {
  return Array.flatMap(suppliersOf(wrappers), (wrapper) => {
    return Array.filterMap(standardCommands(command), (stage) => {
      const args = stringArguments(stage.args, location);
      const run = interpreterRun(stage.command, args, stage.options.cwd ?? location.cwd);

      if (Option.isNone(run) || Option.isSome(run.value.inline) || !takesScript(run.value, wrapper, args)) {
        return Result.failVoid;
      }

      return Result.succeed(supplied(supplierName(wrapper), run.value));
    });
  });
};

/**
 * Why the interpreters `find -exec` runs are asked about: one with no inline code whose script path is `{}`, or that
 * reads its code from its input.
 */
const findProblems = (stage: ChildProcess.StandardCommand, location: Location): readonly Unresolved[] => {
  return Array.filterMap(findRuns(stage, location), (run) => {
    if (Option.isSome(run.inline) || !(run.stdin || namesPlaceholder(run, [DEFAULT_PLACEHOLDER]))) {
      return Result.failVoid;
    }

    return Result.succeed(supplied('find', run));
  });
};

/**
 * Why the commands of a walk are asked about because a program supplies the script path of an interpreter they run:
 * `xargs`, `parallel` and `find -exec`.
 */
export const suppliedScriptProblems = (invocations: readonly Invocation[], location: Location): readonly Unresolved[] => {
  return Array.dedupe([
    ...Array.flatMap(invocations, (invocation) => {
      return suppliedRuns(invocation, location);
    }),
    ...Array.flatMap(invocations, ({ command }) => {
      return Array.flatMap(standardCommands(command), (stage) => {
        return findProblems(stage, location);
      });
    }),
  ]);
};
