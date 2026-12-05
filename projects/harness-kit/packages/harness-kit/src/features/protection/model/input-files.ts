import { type AnyRedirection, type Command, type CommandLineWalk, commandWords, type Invocation, type Location, type Script, wordScripts, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, Predicate, Result } from 'effect';
import type { ChildProcess } from 'effect/process';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { feedingPlaces, lineCommands, mayFeed, mayFeedUnnamed } from '#src/features/protection/model/feeding-places.ts';
import { isInputFile } from '#src/features/protection/model/interpreter-runs.ts';
import { echoedText, type InterpreterInput, invocationInput, isReaderStage, operandFiles, readerSegments, unresolvedFile, unresolvedOperands, walkedReaders } from '#src/features/protection/model/piped-input.ts';
import { firstProgram, type Reader, topLevelReaders } from '#src/features/protection/model/top-level-readers.ts';
import { resolvePath } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * The programs whose output the precise input follows into an interpreter: they print their arguments or the files they
 * are given, nothing else.
 */
const FEEDERS = ['echo', 'printf', 'cat'];

/**
 * The text a redirection hands its command as input: a heredoc's body, a here-string's word; none for a file.
 */
const redirectedText = (redirection: AnyRedirection): readonly string[] => {
  return Match.valueTags(redirection, {
    Heredoc: ({ body }) => {
      return Option.toArray(body);
    },
    HereString: ({ word }) => {
      return [wordText(word)];
    },
    Redirection: Function.constant([]),
  });
};

/**
 * The redirections a command carries itself; none for a function definition, whose redirections apply to its calls.
 */
const redirectionsOf = (command: Command) => {
  if (Predicate.isTagged(command, 'FunctionDefinition')) {
    return [];
  }

  return command.redirections;
};

/**
 * The text the heredocs and here-strings of a command give it.
 */
const commandRedirectedText = (command: Command) => {
  return Array.flatMap(redirectionsOf(command), redirectedText);
};

/**
 * The `<` redirections of a command as the walk found them (by identity).
 */
const inputTargets = (command: Command, walk: CommandLineWalk) => {
  return Array.filterMap(redirectionsOf(command), (redirection) => {
    if (!Predicate.isTagged(redirection, 'Redirection') || !Array.contains(['<', '<>'], redirection.operator)) {
      return Result.failVoid;
    }

    return Option.match(
      Array.findFirst(walk.redirections, (found) => {
        return found.redirection === redirection;
      }),
      {
        onNone: Function.constant(Result.failVoid),
        onSome: Result.succeed,
      },
    );
  });
};

/**
 * The files the `<` redirections of a command open, each as the walk resolved it from the folder its command runs in.
 */
const inputRedirections = (command: Command, walk: CommandLineWalk, location: Location) => {
  return Array.map(inputTargets(command, walk), ({ folder, path, target }) => {
    return Option.getOrElse(path, () => {
      return resolvePath(Option.getOrElse(folder, Function.constant(location.cwd)), expanded(location, target));
    });
  });
};

/**
 * The files the `<` redirections of a command open that the guards cannot name, since their target is a variable the
 * walk does not know or a pattern (`< held*`).
 */
const unresolvedRedirections = (command: Command, walk: CommandLineWalk) => {
  return Array.flatMap(inputTargets(command, walk), ({ target }) => {
    return unresolvedFile(target);
  });
};

/**
 * What the heredocs, here-strings and `<` redirections of the given commands hand an interpreter.
 */
const redirectedInput = (commands: readonly Command[], walk: CommandLineWalk, location: Location): InterpreterInput => {
  return {
    files: Array.flatMap(commands, (command) => {
      return inputRedirections(command, walk, location);
    }),
    text: Array.flatMap(commands, commandRedirectedText),
    unresolved: Array.flatMap(commands, (command) => {
      return unresolvedRedirections(command, walk);
    }),
  };
};

/**
 * What the given commands hand an interpreter as the files they name (`cat x.py`, `head -100 x.py`).
 */
const operandInput = (stages: readonly ChildProcess.StandardCommand[], unnamed: readonly ChildProcess.StandardCommand[], location: Location): InterpreterInput => {
  return {
    files: Array.flatMap(stages, (stage) => {
      return operandFiles(stage, location);
    }),
    text: [],
    unresolved: Array.flatMap(unnamed, (stage) => {
      return unresolvedOperands(stage, location);
    }),
  };
};

/**
 * The commands of the invocations of a walk, a pipe's commands one by one.
 */
const stagesOf = (invocations: readonly Invocation[]) => {
  return Array.flatMap(invocations, ({ command }) => {
    return standardCommands(command);
  });
};

/**
 * The stages that may feed an interpreter: those that are no reader themselves, since an interpreter that reads its code from
 * its input takes its own arguments as argv, which no one feeds to anything.
 */
const feedingStages = (invocations: readonly Invocation[], location: Location) => {
  return Array.filter(stagesOf(invocations), (stage) => {
    return !isReaderStage(stage, location);
  });
};

/**
 * The inputs put together.
 */
const mergedInput = (inputs: readonly InterpreterInput[]): InterpreterInput => {
  return {
    files: Array.dedupe(
      Array.flatMap(inputs, ({ files }) => {
        return files;
      }),
    ),
    text: Array.flatMap(inputs, ({ text }) => {
      return text;
    }),
    unresolved: Array.dedupe(
      Array.flatMap(inputs, ({ unresolved }) => {
        return unresolved;
      }),
    ),
  };
};

/**
 * A command line as the guards read it: its top-level script, that and the scripts the walk derived from text, the walk and
 * where the line starts.
 */
interface Line {
  readonly location: Location;
  readonly script: Script;
  readonly scripts: readonly Script[];
  readonly walk: CommandLineWalk;
}

/**
 * Everything the line could feed an interpreter: the text of every heredoc and here-string, the arguments of every `echo`
 * and `printf` command, the files of every `<` redirection, and the file operands of the commands that may feed one
 * (`mayFeed`) and of those before it in its own pipe, at any depth, in derived scripts and process substitutions too. The
 * files another command of the line names (`wc -l notes.md` after a group) are no input of any interpreter and are left
 * out.
 */
const wholeLineInput = ({ location, script, scripts, walk }: Line): InterpreterInput => {
  const where = feedingPlaces(script, readerSegments(walk, location));

  const feeding = Array.filter(walk.invocations, (invocation) => {
    return mayFeed(where, invocation);
  });

  return mergedInput([
    redirectedInput(lineCommands(scripts), walk, location),
    operandInput(
      feedingStages(feeding, location),
      feedingStages(
        Array.filter(feeding, (invocation) => {
          return mayFeedUnnamed(where, invocation);
        }),
        location,
      ),
      location,
    ),
    {
      files: [],
      text: Array.flatMap(stagesOf(walk.invocations), echoedText),
      unresolved: [],
    },
    ...Array.map(walk.invocations, (invocation) => {
      return invocationInput(invocation, location);
    }),
  ]);
};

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
 * script is a simple command after `echo`, `printf` and `cat` simple commands only, the line holds no process or command
 * substitution, and no `exec` with redirections only gives its shell a new input.
 */
const isSimpleLine = (commands: readonly Command[], readers: readonly Reader[], walked: number) => {
  const functions = functionNames(commands);

  if (walked > readers.length || Array.some(commands, holdsSubstitution)) {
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
 * What the commands of a reader's pipeline hand it through redirections: the files of the `<` redirections of its stages
 * up to it, and their heredocs and here-strings.
 */
const redirectionInput = (reader: Reader, walk: CommandLineWalk, location: Location): InterpreterInput => {
  return redirectedInput(stagesUpTo(reader), walk, location);
};

/**
 * What the commands of a line in the simplest shape hand its interpreters: the redirections of each reader's pipeline up to
 * it, and what the commands before an interpreter of a pipe feed it.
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
 * The input of a line with what the guards cannot name left in only when the line runs an interpreter that reads its code
 * from its input (`walked` of them), since no other line is fed by it.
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
 * What reaches the interpreters a command line runs that read their code from their input, each from the folder its own
 * command runs in, as the one input of them all.
 *
 * The input is told precisely only in the simplest shape of a line (`isSimpleLine`): every such interpreter is a simple
 * command of the top-level script, only `echo`, `printf` and `cat` simple commands come before it in its pipeline, the
 * line calls no function in that pipeline, holds no process or command substitution and no `exec` with redirections only,
 * and no interpreter is given a file descriptor (`/dev/stdin`, `/dev/fd/3`) as its script. The input is then the heredocs, here-strings and `<`
 * files of those commands and the arguments of the `echo` and `printf` commands and the file operands of the `cat`
 * commands before the interpreter. In every other shape (a group, a subshell, a branch, a loop or a function body,
 * `sh -c`, `eval`, any other program in the pipeline, the walk finding an interpreter the top-level script does not
 * hold) the input is all the line could feed (`wholeLineInput`). A file the input names by a variable, a pattern or a brace
 * group is no input the guards can read: it is asked about (`unresolved`), for a line that runs such an interpreter.
 */
export const interpreterInput = (script: Script, walk: CommandLineWalk, location: Location): InterpreterInput => {
  const scripts = [
    script,
    ...Array.map(walk.derived, (found) => {
      return found.script;
    }),
  ];

  const readers = topLevelReaders(script, location.cwd);

  const walked = walkedReaders(walk, location);

  if (!isSimpleLine(lineCommands(scripts), readers, walked)) {
    return askedOnlyForReaders(
      walked,
      wholeLineInput({
        location,
        script,
        scripts,
        walk,
      }),
    );
  }

  return askedOnlyForReaders(walked, preciseInput(readers, walk, location));
};
