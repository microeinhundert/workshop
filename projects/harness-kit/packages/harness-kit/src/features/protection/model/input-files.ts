import { allPipelines, type AnyRedirection, type Command, type CommandLineWalk, type Location, nestedScripts, programName, type Script, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Result } from 'effect';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { catFiles, echoedText, type InterpreterInput, invocationInput, walkedReaders } from '#src/features/protection/model/piped-input.ts';
import { resolvePath } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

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
 * Nothing: what reaches a command that no enclosing command and no earlier stage feeds.
 */
const NOTHING: InterpreterInput = {
  files: [],
  text: [],
};

/**
 * What two feeds give together.
 */
const together = (left: InterpreterInput, right: InterpreterInput): InterpreterInput => {
  return {
    files: [...left.files, ...right.files],
    text: [...left.text, ...right.text],
  };
};

/**
 * Everything the line could feed an interpreter, for what the syntax tree does not say which command feeds: the text of
 * every heredoc and here-string, the arguments of every `echo` and `printf` command, the files of every `<` redirection
 * and every `cat` command.
 */
const wholeLineInput = (scripts: readonly Script[], walk: CommandLineWalk, location: Location): InterpreterInput => {
  const commands = Array.flatMap(scripts, (script) => {
    return Array.flatMap(allPipelines(script), ({ commands: found }) => {
      return found;
    });
  });

  const stages = Array.flatMap(walk.invocations, ({ command }) => {
    return standardCommands(command);
  });

  return {
    files: [
      ...Array.flatMap(commands, (command) => {
        return inputRedirections(command, walk, location);
      }),
      ...Array.flatMap(stages, (stage) => {
        return catFiles(stage, location);
      }),
    ],
    text: [...Array.flatMap(commands, commandRedirectedText), ...Array.flatMap(stages, echoedText)],
  };
};

/**
 * What a walk of a line holds that reading its input needs: the walk, where the line runs, and everything the line could
 * feed (`wholeLineInput`).
 */
interface LineInput {
  readonly location: Location;
  readonly walk: CommandLineWalk;
  readonly whole: InterpreterInput;
}

/**
 * What the commands of a pipeline hand the one at the given index through redirections: its own `<` files, and the text
 * of its own heredocs and here-strings and of those of the commands before it.
 */
const stageInput = (commands: readonly Command[], index: number, { location, walk }: LineInput): InterpreterInput => {
  return {
    files: pipe(
      Array.get(commands, index),
      Option.toArray,
      Array.flatMap((command) => {
        return inputRedirections(command, walk, location);
      }),
    ),
    text: Array.flatMap(Array.take(commands, index + 1), commandRedirectedText),
  };
};

/**
 * Whether the tree does not say what feeds the commands a command nests: the body of a function, whose calls carry the
 * redirections, and a compound command after another stage of its pipeline (`echo x | { node; }`); they get all the line
 * could feed.
 */
const feedsUnknown = (command: Command, index: number) => {
  if (Predicate.isTagged(command, 'FunctionDefinition')) {
    return true;
  }

  return index > 0 && !Predicate.isTagged(command, 'SimpleCommand');
};

/**
 * What a script's commands that read their code from their input are fed, as the syntax tree holds it, one entry for each
 * such simple command at any depth. A command is fed by what its enclosing commands carry (`{ node; } <<EOF`,
 * `( python3 ) < x.py`, `if …; then node; fi <<EOF`), by its own redirections and by the heredocs of the commands before
 * it in its pipeline (`feedsUnknown` for where the tree does not say).
 */
const scriptInputs = (script: Script, inherited: InterpreterInput, line: LineInput): readonly InterpreterInput[] => {
  const commands = Array.flatMap(script.statements, ({ body }) => {
    return Array.flatMap(body.pipelines, (pipeline) => {
      return [pipeline.commands];
    });
  });

  return Array.flatMap(commands, (stages) => {
    return Array.flatMap(stages, (command, index) => {
      const staged = together(inherited, stageInput(stages, index, line));
      const feed = feedsUnknown(command, index) ? line.whole : staged;

      const nested = Array.flatMap(nestedScripts(command), (inner) => {
        return scriptInputs(inner, feed, line);
      });

      if (!Predicate.isTagged(command, 'SimpleCommand') || !readsCode(Array.map(command.words, wordText), line.location.cwd)) {
        return nested;
      }

      return [staged, ...nested];
    });
  });
};

/**
 * Whether a command is `exec` with redirections only (`exec <<EOF`, `exec < x.py`), which gives the line's shell a new
 * input.
 */
const rebindsOwnInput = (command: Command) => {
  if (!Predicate.isTagged(command, 'SimpleCommand')) {
    return false;
  }

  return Array.isReadonlyArrayNonEmpty(command.redirections) && Array.join(Array.map(command.words, wordText), ' ') === 'exec';
};

/**
 * Whether a command of the line gives the line's shell a new input: every command after it reads that input, which the
 * tree does not tie to the commands that read it.
 */
const rebindsInput = (scripts: readonly Script[]) => {
  return Array.some(scripts, (script) => {
    return Array.some(allPipelines(script), ({ commands }) => {
      return Array.some(commands, rebindsOwnInput);
    });
  });
};

/**
 * Whether the tree does not account for what feeds the interpreters of the line that read their code from their input:
 * the walk finds more of them than the simple commands of the tree give, or the line gives its shell a new input.
 */
const unaccounted = (scripts: readonly Script[], parsed: number, { location, walk }: LineInput) => {
  const readers = walkedReaders(walk, location);

  if (readers > parsed) {
    return true;
  }

  return readers > 0 && rebindsInput(scripts);
};

/**
 * What reaches the interpreters a command line runs that read their code from their input, each from the folder its own
 * command runs in: the heredocs, here-strings and `<` redirections on the interpreter or on a command that encloses it
 * (a group, subshell, branch, loop), and the heredocs of the commands before it in its pipeline, the arguments of the
 * `echo` and `printf` commands before it and the file operands of the `cat` commands before it. The scripts of
 * `sh -c`, `eval` and the like count as part of the line (`walk.derived`); a command of another pipeline of the line
 * feeds it nothing. Where the syntax tree does not say what feeds such an interpreter (it is in a function body or after
 * another stage inside a group, the line gives the shell a new input with `exec <<EOF`, or the walk finds an interpreter
 * of this kind that no simple command of the tree accounts for), it is all the line could feed (`wholeLineInput`).
 */
export const interpreterInput = (script: Script, walk: CommandLineWalk, location: Location): InterpreterInput => {
  const derived = Array.map(walk.derived, (found) => {
    return found.script;
  });

  const scripts = [script, ...derived];

  const line: LineInput = {
    location,
    walk,
    whole: wholeLineInput(scripts, walk, location),
  };

  const parsed = Array.flatMap(scripts, (each) => {
    return scriptInputs(each, NOTHING, line);
  });

  const walked = Array.map(walk.invocations, (invocation) => {
    return invocationInput(invocation, location);
  });

  const all = [...parsed, ...walked, ...(unaccounted(scripts, parsed.length, line) ? [line.whole] : [])];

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
