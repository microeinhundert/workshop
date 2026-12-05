import { allPipelines, type AnyRedirection, type Command, type CommandLineWalk, commandWords, type Location, programName, type Script, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Result } from 'effect';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { interpreterRun, isInputFile } from '#src/features/protection/model/interpreter-runs.ts';
import { echoedText, type InterpreterInput, invocationInput, operandFiles, walkedReaders } from '#src/features/protection/model/piped-input.ts';
import { resolvePath } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * The programs that run the command after them.
 */
const WRAPPERS = ['sudo', 'doas', 'env', 'nice', 'nohup', 'time', 'command', 'exec', 'timeout', 'stdbuf', 'setsid'];

/**
 * The programs whose output the precise input follows into an interpreter: they print their arguments or the files they
 * are given, nothing else.
 */
const FEEDERS = ['echo', 'printf', 'cat'];

/**
 * The program a simple command starts, by its words; empty for none.
 */
const firstProgram = (words: readonly string[]) => {
  return pipe(Array.head(words), Option.map(programName), Option.getOrElse(Function.constant('')));
};

/**
 * Whether a simple command runs an interpreter that reads its code from its input from the given word on.
 */
const readsCodeFrom = (words: readonly string[], start: number, folder: string) => {
  return Option.exists(Array.get(words, start), (program) => {
    return Option.exists(interpreterRun(program, Array.drop(words, start + 1), folder), ({ stdin }) => {
      return stdin;
    });
  });
};

/**
 * Whether a simple command runs an interpreter that reads its code from its input, itself or behind a wrapper.
 */
const readsCode = (words: readonly string[], folder: string) => {
  if (readsCodeFrom(words, 0, folder)) {
    return true;
  }

  if (!Array.contains(WRAPPERS, firstProgram(words))) {
    return false;
  }

  return Array.some(words, (_, index) => {
    return readsCodeFrom(words, index, folder);
  });
};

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
 * The files the `<` redirections of a command open, each as the walk resolved it from the folder its command runs in
 * (the redirection is found in the walk by identity).
 */
const inputRedirections = (command: Command, walk: CommandLineWalk, location: Location) => {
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
        onSome: ({ folder, path, target }) => {
          return Result.succeed(
            Option.getOrElse(path, () => {
              return resolvePath(Option.getOrElse(folder, Function.constant(location.cwd)), expanded(location, target));
            }),
          );
        },
      },
    );
  });
};

/**
 * Every command of the given scripts, at any depth: those of groups, branches, loops, function bodies and substitutions.
 */
const lineCommands = (scripts: readonly Script[]) => {
  return Array.flatMap(scripts, (script) => {
    return Array.flatMap(allPipelines(script), ({ commands }) => {
      return commands;
    });
  });
};

/**
 * Everything the line could feed an interpreter: the text of every heredoc and here-string, the arguments of every `echo`
 * and `printf` command, the files of every `<` redirection and the file operands of every other command (a `cat` or a
 * `head` of the line may feed it), at any depth, in derived scripts and process substitutions too.
 */
const wholeLineInput = (scripts: readonly Script[], walk: CommandLineWalk, location: Location): InterpreterInput => {
  const commands = lineCommands(scripts);

  const stages = Array.flatMap(walk.invocations, ({ command }) => {
    return standardCommands(command);
  });

  return {
    files: [
      ...Array.flatMap(commands, (command) => {
        return inputRedirections(command, walk, location);
      }),
      ...Array.flatMap(stages, (stage) => {
        return operandFiles(stage, location);
      }),
    ],
    text: [...Array.flatMap(commands, commandRedirectedText), ...Array.flatMap(stages, echoedText)],
  };
};

/**
 * A pipeline of the top-level script with the index of a stage in it that reads its code from its input.
 */
interface Reader {
  readonly index: number;
  readonly stages: readonly Command[];
}

/**
 * The stages of the top-level script that read their code from their input, each with its pipeline.
 */
const topLevelReaders = (script: Script, folder: string): readonly Reader[] => {
  return Array.flatMap(script.statements, ({ body }) => {
    return Array.flatMap(body.pipelines, ({ commands: stages }) => {
      return Array.filterMap(stages, (stage, index) => {
        if (!Predicate.isTagged(stage, 'SimpleCommand') || !readsCode(Array.map(stage.words, wordText), folder)) {
          return Result.failVoid;
        }

        return Result.succeed<Reader>({
          index,
          stages,
        });
      });
    });
  });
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
 * Whether a command of the line holds a process substitution (`<(…)`) among its words or redirection targets.
 */
const holdsProcessSubstitution = (command: Command) => {
  return Array.some(commandWords(command), ({ parts }) => {
    return Array.some(parts, Predicate.isTagged('ProcessSubstitution'));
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
 * script is a simple command after `echo`, `printf` and `cat` simple commands only, the line holds no process
 * substitution, and no `exec` with redirections only gives its shell a new input.
 */
const isSimpleLine = (commands: readonly Command[], readers: readonly Reader[], walked: number) => {
  const functions = functionNames(commands);

  if (walked > readers.length || Array.some(commands, holdsProcessSubstitution)) {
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
  const stages = stagesUpTo(reader);

  return {
    files: Array.flatMap(stages, (stage) => {
      return inputRedirections(stage, walk, location);
    }),
    text: Array.flatMap(stages, commandRedirectedText),
  };
};

/**
 * What reaches the interpreters a command line runs that read their code from their input, each from the folder its own
 * command runs in, as the one input of them all.
 *
 * The input is told precisely only in the simplest shape of a line (`isSimpleLine`): every such interpreter is a simple
 * command of the top-level script, only `echo`, `printf` and `cat` simple commands come before it in its pipeline, the
 * line calls no function in that pipeline, holds no process substitution and no `exec` with redirections only, and no
 * interpreter is given `/dev/stdin` or `/dev/fd/0` as its script. The input is then the heredocs, here-strings and `<`
 * files of those commands and the arguments of the `echo` and `printf` commands and the file operands of the `cat`
 * commands before the interpreter. In every other shape (a group, a subshell, a branch, a loop or a function body,
 * `sh -c`, `eval`, any other program in the pipeline, the walk finding an interpreter the top-level script does not
 * hold) the input is all the line could feed (`wholeLineInput`).
 */
export const interpreterInput = (script: Script, walk: CommandLineWalk, location: Location): InterpreterInput => {
  const scripts = [
    script,
    ...Array.map(walk.derived, (found) => {
      return found.script;
    }),
  ];

  const readers = topLevelReaders(script, location.cwd);

  const all = isSimpleLine(lineCommands(scripts), readers, walkedReaders(walk, location))
    ? [
        ...Array.map(readers, (reader) => {
          return redirectionInput(reader, walk, location);
        }),
        ...Array.map(walk.invocations, (invocation) => {
          return invocationInput(invocation, location);
        }),
      ]
    : [wholeLineInput(scripts, walk, location)];

  return {
    files: Array.dedupe(
      Array.flatMap(all, ({ files }) => {
        return files;
      }),
    ),
    text: Array.flatMap(all, ({ text }) => {
      return text;
    }),
  };
};
