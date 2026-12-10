import { type Command, type CommandLineWalk, commandWords, type Location, type Script, wordScripts, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Predicate } from 'effect';

import { lineCommands } from '#src/features/protection/model/feeding-places.ts';
import { isInputFile } from '#src/features/protection/model/interpreter-runs.ts';
import type { InterpreterInput } from '#src/features/protection/model/piped-input.ts';
import { invocationInput, mergedInput, readerInputs, walkedReaders } from '#src/features/protection/model/reader-inputs.ts';
import { redirectedInput } from '#src/features/protection/model/redirected-input.ts';
import { firstProgram, type Reader, topLevelReaders } from '#src/features/protection/model/top-level-readers.ts';
import { wholeLineInput } from '#src/features/protection/model/whole-line-input.ts';

/**
 * The programs whose output the precise input follows into an interpreter: they print their arguments or the files they
 * are given, nothing else.
 */
const FEEDERS = ['echo', 'printf', 'cat'];

/**
 * Whether a command of the line is `exec` with redirections only (`exec <<EOF`, `exec < x.py`), which gives the line's
 * shell a new input.
 */
const rebindsOwnInput = (command: Command) => {
  if (!Predicate.isTagged(command, 'SimpleCommand')) {
    return false;
  }

  return Array.isReadonlyArrayNonEmpty(command.redirections) && Array.join(Array.map(command.words, wordText), ' ') === 'exec';
};

/**
 * Whether a command of the line holds a substitution, of a process (`<(…)`) or of a command (`$(…)`, a backtick), among
 * its words, here-strings, redirection targets or the body of an unquoted heredoc, at any depth of quotes and braces:
 * the output of the command in it may feed an interpreter through a pipe, a variable or a file.
 */
const holdsSubstitution = (command: Command) => {
  return Array.some(commandWords(command), (word) => {
    return Array.isReadonlyArrayNonEmpty(wordScripts(word));
  });
};

/**
 * The names of the functions the line defines.
 */
const functionNames = (commands: readonly Command[]) => {
  return Array.flatMap(commands, (command) => {
    if (!Predicate.isTagged(command, 'FunctionDefinition')) {
      return [];
    }

    return [command.name];
  });
};

/**
 * Whether a stage of a reader's pipeline keeps the input precise: a simple command that calls no function of the line
 * and, before the reader, is an `echo`, `printf` or `cat`, or, the reader itself, is not given `/dev/stdin` or
 * `/dev/fd/0` as its script.
 */
const keepsPrecise = (stage: Command, isReader: boolean, functions: readonly string[]) => {
  if (!Predicate.isTagged(stage, 'SimpleCommand')) {
    return false;
  }

  const words = Array.map(stage.words, wordText);
  const program = firstProgram(words);

  if (Array.contains(functions, program)) {
    return false;
  }

  if (isReader) {
    return !Array.some(words, isInputFile);
  }

  return Array.contains(FEEDERS, program);
};

/**
 * The stages of a reader's pipeline up to and including it.
 */
const stagesUpTo = ({ index, stages }: Reader) => {
  return Array.take(stages, index + 1);
};

/**
 * Whether the line is in the simplest shape, where the input of an interpreter is told precisely: the walk finds no
 * interpreter that reads its code from its input that the top-level script does not hold, every such interpreter of the
 * script is a simple command after `echo`, `printf` and `cat` simple commands only, the line holds no process or
 * command substitution, and no `exec` with redirections only gives its shell a new input.
 */
const isSimpleLine = (commands: readonly Command[], readers: readonly Reader[], walked: number) => {
  const functions = functionNames(commands);

  const supplied = Array.some(readers, (reader) => {
    return reader.supplied;
  });

  if (walked > readers.length || supplied || Array.some(commands, holdsSubstitution)) {
    return false;
  }

  if (Array.isReadonlyArrayNonEmpty(readers) && Array.some(commands, rebindsOwnInput)) {
    return false;
  }

  return Array.every(readers, (reader) => {
    return Array.every(stagesUpTo(reader), (stage, position) => {
      return keepsPrecise(stage, position === reader.index, functions);
    });
  });
};

/**
 * What the commands of a reader's pipeline hand it through redirections: the files of the `<` redirections of its
 * stages up to it, and their heredocs and here-strings.
 */
const redirectionInput = (reader: Reader, walk: CommandLineWalk, location: Location): InterpreterInput => {
  return redirectedInput(stagesUpTo(reader), walk, location);
};

/**
 * What the commands of a line in the simplest shape hand its interpreters: the redirections of each reader's pipeline
 * up to it, and what the commands before an interpreter of a pipe feed it.
 */
const preciseInput = (readers: readonly Reader[], walk: CommandLineWalk, location: Location) => {
  return mergedInput([
    ...Array.map(readers, (reader) => {
      return redirectionInput(reader, walk, location);
    }),
    ...Array.map(walk.invocations, (invocation) => {
      return invocationInput(invocation, location);
    }),
  ]);
};

/**
 * What each interpreter that reads its code from its input gets in a line of the simplest shape, in the order of the
 * walk: the redirections of its pipeline up to it and what the commands before it in its pipe feed it, each told apart
 * from those of the others. When the top-level script and the walk do not find the same interpreters, each gets the
 * input of them all.
 */
const preciseReaderInputs = (redirected: readonly InterpreterInput[], walked: readonly InterpreterInput[], all: InterpreterInput) => {
  if (walked.length !== redirected.length) {
    return Array.map(walked, Function.constant(all));
  }

  return Array.zipWith(redirected, walked, (redirection, fed) => {
    return mergedInput([redirection, fed]);
  });
};

/**
 * The input of a line with what the guards cannot name left in only when the line runs an interpreter that reads its
 * code from its input (`walked` of them), since no other line is fed by it.
 */
const askedOnlyForReaders = (walked: number, input: InterpreterInput): InterpreterInput => {
  if (walked > 0) {
    return input;
  }

  return {
    ...input,
    unresolved: [],
  };
};

/**
 * What reaches the interpreters a command line runs that read their code from their input.
 */
export interface LineInput {
  /**
   * What reaches all of them together, whose `unresolved` the line is asked about.
   */
  readonly all: InterpreterInput;
  /**
   * What reaches each of them, one per interpreter in the order of the walk, as `lineInterpreters` finds them.
   */
  readonly readers: readonly InterpreterInput[];
}

/**
 * What reaches the interpreters of a line in the simplest shape, all together and each told apart.
 */
const preciseLineInput = (readers: readonly Reader[], walk: CommandLineWalk, location: Location): LineInput => {
  const all = preciseInput(readers, walk, location);

  return {
    all: askedOnlyForReaders(walkedReaders(walk, location), all),
    readers: preciseReaderInputs(
      Array.map(readers, (reader) => {
        return redirectionInput(reader, walk, location);
      }),
      Array.flatMap(walk.invocations, (invocation) => {
        return readerInputs(invocation, location);
      }),
      all,
    ),
  };
};

/**
 * What reaches the interpreters a command line runs that read their code from their input, each from the folder its own
 * command runs in.
 *
 * The input is told precisely, interpreter by interpreter, only in the simplest shape of a line (`isSimpleLine`): every
 * such interpreter is a simple command of the top-level script, only `echo`, `printf` and `cat` simple commands come
 * before it in its pipeline, no program supplies it (`xargs`, a `coproc`), the line calls no function in that pipeline,
 * holds no process or command substitution and no `exec` with redirections only, and no interpreter is given a file
 * descriptor (`/dev/stdin`, `/dev/fd/3`) as its script. The input of one is then the heredocs, here-strings and `<`
 * files of its pipeline up to it and the arguments of the `echo` and `printf` commands and the file operands of the
 * `cat` commands before it. In every other shape (a group, a subshell, a branch, a loop or a function body, `sh -c`,
 * `eval`, any other program in the pipeline, the walk finding an interpreter the top-level script does not hold) the
 * input of each is all the line could feed (`wholeLineInput`), and a stage before it that may turn text into other code
 * (`base64 -d`, `tr`, `rev`) is asked about. A file the input names by a variable, a pattern or a brace group is no
 * input the guards can read: it is asked about (`unresolved`), for a line that runs such an interpreter.
 */
export const interpreterInputs = (script: Script, walk: CommandLineWalk, location: Location): LineInput => {
  const scripts = [
    script,
    ...Array.map(walk.derived, (found) => {
      return found.script;
    }),
  ];

  const readers = topLevelReaders(script, location.cwd);

  const walked = walkedReaders(walk, location);

  if (!isSimpleLine(lineCommands(scripts), readers, walked)) {
    const all = wholeLineInput({
      location,
      script,
      scripts,
      walk,
    });

    return {
      all: askedOnlyForReaders(walked, all),
      readers: Array.map(
        Array.flatMap(walk.invocations, (invocation) => {
          return readerInputs(invocation, location);
        }),
        Function.constant(all),
      ),
    };
  }

  return preciseLineInput(readers, walk, location);
};
