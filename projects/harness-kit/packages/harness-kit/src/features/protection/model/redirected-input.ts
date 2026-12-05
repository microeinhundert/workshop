import { type AnyRedirection, type Command, type CommandLineWalk, type Invocation, type Location, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, Predicate, Result } from 'effect';
import type { ChildProcess } from 'effect/process';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { isSupplied } from '#src/features/protection/model/fed-runs.ts';
import { type InterpreterInput, operandFiles, unresolvedFile, unresolvedOperands } from '#src/features/protection/model/piped-input.ts';
import { isReaderStage } from '#src/features/protection/model/reader-inputs.ts';
import { resolvePath } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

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
export const redirectedInput = (commands: readonly Command[], walk: CommandLineWalk, location: Location): InterpreterInput => {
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
export const operandInput = (stages: readonly ChildProcess.StandardCommand[], unnamed: readonly ChildProcess.StandardCommand[], location: Location): InterpreterInput => {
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
export const stagesOf = (invocations: readonly Invocation[]) => {
  return Array.flatMap(invocations, ({ command }) => {
    return standardCommands(command);
  });
};

/**
 * The stages that may feed an interpreter: those that are no reader themselves, since an interpreter that reads its code from
 * its input takes its own arguments as argv, which no one feeds to anything.
 */
export const feedingStages = (invocations: readonly Invocation[], location: Location) => {
  return Array.flatMap(invocations, ({ command, wrappers }) => {
    return Array.filter(standardCommands(command), (stage) => {
      return !isReaderStage(stage, location, isSupplied(wrappers));
    });
  });
};
