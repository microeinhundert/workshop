import { allPipelines, type AnyRedirection, type Command, type CommandLineWalk, type Invocation, type Location, type Pipeline, programName, type Script, type SimpleCommand, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Result, String } from 'effect';
import type { ChildProcess } from 'effect/process';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { resolvePath } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * What reaches the interpreters of a line that read their code from their input: the text of heredocs, here-strings
 * and echoed arguments, and the files, as absolute paths.
 */
export interface InterpreterInput {
  readonly files: readonly string[];
  readonly text: readonly string[];
}

/**
 * The programs that run the command after them.
 */
const WRAPPERS = ['sudo', 'doas', 'env', 'nice', 'nohup', 'time', 'command', 'exec', 'timeout', 'stdbuf', 'setsid'];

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
 * The file operands of a `cat` command's arguments, the files it feeds the next command of a pipeline.
 */
const catOperands = (args: readonly string[]) => {
  return Array.filter(args, (arg) => {
    return arg !== '-' && !pipe(arg, String.startsWith('-'));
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
 * The text the heredocs and here-strings of a command give it.
 */
const commandRedirectedText = (command: Command) => {
  if (Predicate.isTagged(command, 'FunctionDefinition')) {
    return [];
  }

  return Array.flatMap(command.redirections, redirectedText);
};

/**
 * The files the `<` redirections of a simple command open, each as the walk resolved it from the folder its command
 * runs in (the redirection is found in the walk by identity).
 */
const inputRedirections = (command: SimpleCommand, walk: CommandLineWalk, location: Location) => {
  return Array.filterMap(command.redirections, (redirection) => {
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
 * What reaches the commands of a pipeline that read their code from their input, as the syntax tree holds it: for each
 * such simple command, the text of its own heredocs and here-strings and of those of the commands before it in the
 * pipeline, and the files its `<` redirections open.
 */
const pipelineInput = (pipeline: Pipeline, walk: CommandLineWalk, location: Location): InterpreterInput => {
  const inputs = Array.filterMap(pipeline.commands, (command, index) => {
    if (!Predicate.isTagged(command, 'SimpleCommand') || !readsCode(Array.map(command.words, wordText), location.cwd)) {
      return Result.failVoid;
    }

    return Result.succeed({
      files: inputRedirections(command, walk, location),
      text: Array.flatMap(Array.take(pipeline.commands, index + 1), commandRedirectedText),
    });
  });

  return {
    files: Array.flatMap(inputs, ({ files }) => {
      return files;
    }),
    text: Array.flatMap(inputs, ({ text }) => {
      return text;
    }),
  };
};

/**
 * The text of an `echo` or `printf` command's arguments, which a pipe feeds the next command.
 */
const echoedText = ({ args, command: program }: ChildProcess.StandardCommand) => {
  if (!Array.contains(['echo', 'printf'], programName(program))) {
    return [];
  }

  return Array.filter(args, Predicate.isString);
};

/**
 * The arguments of a command that are text, with the line's variables expanded.
 */
const stringArguments = (args: readonly unknown[], location: Location) => {
  return Array.filterMap(args, (arg) => {
    if (!Predicate.isString(arg)) {
      return Result.failVoid;
    }

    return Result.succeed(expanded(location, arg));
  });
};

/**
 * The files a `cat` command in a pipeline feeds the next command, each resolved from the folder the `cat` runs in.
 */
const catFiles = ({ args, command: program, options }: ChildProcess.StandardCommand, location: Location) => {
  if (programName(program) !== 'cat') {
    return [];
  }

  return Array.map(catOperands(stringArguments(args, location)), (file) => {
    return resolvePath(options.cwd ?? location.cwd, file);
  });
};

/**
 * What the commands before an interpreter that reads its code from its input feed it, in a command of the walk: the
 * arguments of the `echo` and `printf` commands and the files of the `cat` commands that precede it in its pipe.
 */
const invocationInput = ({ command }: Invocation, location: Location): InterpreterInput => {
  const stages = standardCommands(command);

  const readers = Array.filterMap(stages, (stage, index) => {
    const run = interpreterRun(stage.command, stringArguments(stage.args, location), stage.options.cwd ?? location.cwd);

    if (
      !Option.exists(run, ({ stdin }) => {
        return stdin;
      })
    ) {
      return Result.failVoid;
    }

    return Result.succeed(Array.take(stages, index));
  });

  const before = Array.flatten(readers);

  return {
    files: Array.flatMap(before, (stage) => {
      return catFiles(stage, location);
    }),
    text: Array.flatMap(before, echoedText),
  };
};

/**
 * What reaches the interpreters a command line runs that read their code from their input, each from the folder its own
 * command runs in: the heredocs, here-strings and `<` redirections on the interpreter, and the heredocs of the commands
 * before it in its pipeline, the arguments of the `echo` and `printf` commands before it and the file operands of the
 * `cat` commands before it. The scripts of `sh -c`, `eval` and the like count as part of the line (`walk.derived`); a
 * command of another pipeline of the line feeds it nothing.
 */
export const interpreterInput = (script: Script, walk: CommandLineWalk, location: Location): InterpreterInput => {
  const derived = Array.map(walk.derived, (found) => {
    return found.script;
  });

  const scripts = [script, ...derived];

  const parsed = Array.flatMap(scripts, (each) => {
    return Array.map(allPipelines(each), (pipeline) => {
      return pipelineInput(pipeline, walk, location);
    });
  });

  const walked = Array.map(walk.invocations, (invocation) => {
    return invocationInput(invocation, location);
  });

  const all = [...parsed, ...walked];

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
