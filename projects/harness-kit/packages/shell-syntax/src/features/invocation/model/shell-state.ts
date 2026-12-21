import { Array, Chunk, Function, HashMap, Match, Option, pipe, Record, String } from 'effect';

import type { Location } from '#src/features/invocation/model/invocation.ts';
import { type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import type { Assignment, Word } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * What the walk knows of the shell at a point of a command line: its folder (nothing once a `cd` went somewhere it
 * cannot follow), the folder before the last `cd`, the `pushd` stack, the variables the line assigned and the functions
 * it defined that move the shell, with what a child shell inherits of them (`child-shell.ts`).
 */
export interface Shell {
  readonly cwd: Option.Option<string>;
  /**
   * The variables the line exported (`export`, `declare -x`), which a child shell inherits.
   */
  readonly exported: readonly string[];
  /**
   * The functions the line exported (`export -f`, `declare -fx`), which a child shell inherits.
   */
  readonly exportedFunctions: readonly string[];
  /**
   * Whether the line may have handed a child shell every variable and function: after `set -a`, or after a script or
   * function the walk cannot read.
   */
  readonly exportsAll: boolean;
  readonly movers: readonly string[];
  readonly previous: Option.Option<string>;
  readonly stack: readonly Option.Option<string>[];
  readonly variables: HashMap.HashMap<string, Option.Option<string>>;
}

/**
 * The options of `cd` and `pushd` that change how a path resolves but not which folder it names.
 */
const DIRECTORY_FLAGS = /^-[LPe@]+$/u;

/**
 * The shell at the start of a command line.
 */
export const makeShell = (location: Location): Shell => {
  return {
    cwd: Option.some(location.cwd),
    exported: [],
    exportedFunctions: [],
    exportsAll: false,
    movers: [],
    previous: Record.get(location.environment, 'OLDPWD'),
    stack: [],
    variables: HashMap.empty(),
  };
};

/**
 * The value of a variable at a point of the line: one the line assigned, the folder for `PWD` and `OLDPWD`, or one of
 * the starting environment.
 */
export const variableLookup = (shell: Shell, location: Location): VariableLookup => {
  return (name) => {
    return Match.value(name).pipe(
      Match.when('PWD', Function.constant(shell.cwd)),
      Match.when('OLDPWD', Function.constant(shell.previous)),
      Match.orElse(() => {
        return Option.getOrElse(HashMap.get(shell.variables, name), () => {
          return Record.get(location.environment, name);
        });
      }),
    );
  };
};

/**
 * A path with its `.` and `..` segments resolved and its slashes collapsed.
 */
const normalize = (path: string) => {
  const written = pipe(path, String.split('/'));

  const segments = Array.reduce(written, Chunk.empty<string>(), (kept, segment) => {
    return Match.value(segment).pipe(
      Match.when('..', () => {
        return Chunk.dropRight(kept, 1);
      }),
      Match.whenOr('', '.', Function.constant(kept)),
      Match.orElse(() => {
        return Chunk.append(kept, segment);
      }),
    );
  });

  return String.concat('/', Array.join(segments, '/'));
};

/**
 * The folder a path names from a folder: an absolute path alone, a relative one below the folder.
 */
export const resolveFrom = (cwd: Option.Option<string>, path: string) => {
  if (pipe(path, String.startsWith('/'))) {
    return Option.some(normalize(path));
  }

  return Option.map(cwd, (folder) => {
    return normalize(`${folder}/${path}`);
  });
};

/**
 * The folder the operand of a `cd` or `pushd` names: its home folder without one, the previous folder for `-`.
 */
const targetFolder = (shell: Shell, lookup: VariableLookup, operand: Option.Option<Word>) => {
  return Option.match(operand, {
    onNone: () => {
      return lookup('HOME');
    },
    onSome: (word) => {
      return Option.flatMap(wordValue(word, lookup), (path) => {
        return Match.value(path).pipe(
          Match.when('-', Function.constant(shell.previous)),
          Match.orElse(() => {
            return resolveFrom(shell.cwd, path);
          }),
        );
      });
    },
  });
};

/**
 * The operand of a `cd` or `pushd`: its first argument that is no option.
 */
const directoryOperand = (args: readonly Word[], texts: readonly string[]) => {
  return pipe(
    Array.findFirstIndex(texts, (text) => {
      return !DIRECTORY_FLAGS.test(text) && text !== '--';
    }),
    Option.flatMap((index) => {
      return Array.get(args, index);
    }),
  );
};

/**
 * The shell after something the walk cannot read moved it (a script it sources, a function that moves): in no folder it
 * knows, before or behind, and with everything it holds handed to a child shell, since what ran may have exported it.
 */
export const lostShell = (shell: Shell): Shell => {
  return {
    ...shell,
    cwd: Option.none(),
    exportsAll: true,
    previous: Option.none(),
    stack: Array.map(shell.stack, () => {
      return Option.none<string>();
    }),
  };
};

/**
 * The shell with a function defined or removed: its name among the movers when it moves the shell, else not.
 */
export const withFunction = (shell: Shell, { moves, name }: { readonly moves: boolean; readonly name: string }): Shell => {
  const others = Array.filter(shell.movers, (mover) => {
    return mover !== name;
  });

  return {
    ...shell,
    movers: moves ? Array.append(others, name) : others,
  };
};

/**
 * The shell after a part of the line that may not run (a pipeline after `&&` or `||`, a branch of an `if` or a `case`,
 * the body of a loop): the shell the part left, with every function that moved the shell before it still among the
 * movers, since the walk cannot tell whether a removal or a redefinition there ran. A name stays a mover where any
 * branch leaves it one: a call of it then loses the shell, which only ever judges more of the line as unknown.
 */
export const mayNotRun = (before: Shell, after: Shell): Shell => {
  return {
    ...after,
    movers: Array.union(before.movers, after.movers),
  };
};

/**
 * The shell after it moved to a folder.
 */
const moveTo = (shell: Shell, cwd: Option.Option<string>): Shell => {
  return {
    ...shell,
    cwd,
    previous: shell.cwd,
  };
};

/**
 * A command that may change the shell's folder: its program name, its argument words and their texts.
 */
interface DirectoryCommand {
  readonly args: readonly Word[];
  readonly program: string;
  readonly texts: readonly string[];
}

/**
 * The shell after `popd`: back at the folder on top of the `pushd` stack, or where it was with an empty stack.
 */
const popDirectory = (shell: Shell): Shell => {
  return Option.match(Array.head(shell.stack), {
    onNone: Function.constant(shell),
    onSome: (top) => {
      return {
        ...moveTo(shell, top),
        stack: Array.drop(shell.stack, 1),
      };
    },
  });
};

/**
 * The shell after `pushd`: in the folder its operand names, or swapped with the top of the stack without one.
 */
const pushDirectory = (shell: Shell, lookup: VariableLookup, operand: Option.Option<Word>): Shell => {
  const target = Option.match(operand, {
    onNone: () => {
      return Option.flatten(Array.head(shell.stack));
    },
    onSome: () => {
      return targetFolder(shell, lookup, operand);
    },
  });

  return {
    ...moveTo(shell, target),
    stack: Array.prepend(Option.isSome(operand) ? shell.stack : Array.drop(shell.stack, 1), shell.cwd),
  };
};

/**
 * The shell after `cd`, `pushd` or `popd`, or nothing for any other command.
 */
export const changeDirectory = (shell: Shell, lookup: VariableLookup, { args, program, texts }: DirectoryCommand) => {
  const operand = directoryOperand(args, texts);

  return Match.value(program).pipe(
    Match.when('cd', () => {
      return Option.some(moveTo(shell, targetFolder(shell, lookup, operand)));
    }),
    Match.when('pushd', () => {
      return Option.some(pushDirectory(shell, lookup, operand));
    }),
    Match.when('popd', () => {
      return Option.some(popDirectory(shell));
    }),
    Match.orElse(() => {
      return Option.none<Shell>();
    }),
  );
};

/**
 * The shell with a variable set to a value, or known to be unknown with none.
 */
export const withVariable = (shell: Shell, name: string, value: Option.Option<string>): Shell => {
  return {
    ...shell,
    variables: HashMap.set(shell.variables, name, value),
  };
};

/**
 * The shell after assignments to its own variables (`DIR=/tmp` alone, or before a command): a variable whose value the
 * walk cannot know (an appended or element assignment too) is known to be unknown, so that it no longer reads from the
 * starting environment.
 */
export const assignVariables = (shell: Shell, lookup: VariableLookup, assignments: readonly Assignment[]): Shell => {
  return {
    ...shell,
    variables: Array.reduce(assignments, shell.variables, (variables, assignment) => {
      const replaced = !assignment.append && Option.isNone(assignment.subscript);

      return HashMap.set(variables, assignment.name, replaced ? wordValue(assignment.value, lookup) : Option.none());
    }),
  };
};
