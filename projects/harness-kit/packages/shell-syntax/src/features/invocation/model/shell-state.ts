import { Array, Function, HashMap, HashSet, Match, Option, pipe, Predicate, Record } from 'effect';

import type { Location } from '#src/features/invocation/model/invocation.ts';
import { resolveFrom } from '#src/features/invocation/model/path-resolution.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { Assignment, Word } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * What the walk knows of the shell at a point of a command line: its folder (nothing once a `cd` went somewhere it
 * cannot follow), the folder before the last `cd`, the `pushd` stack, the variables the line assigned and the functions
 * it defined that move the shell, and those it made read-only.
 */
export interface Shell {
  readonly cwd: Option.Option<string>;
  /**
   * The variables the line made read-only, which only the reading of the shells it may leave tells apart.
   */
  readonly locked: HashSet.HashSet<string>;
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
 * An argument of `cd`, `pushd` or `popd` that reads as an option or as an entry of the stack (`-q`, `+1`), not the lone
 * `-` of the folder before.
 */
const OPTION_LIKE = /^[-+]./u;

/**
 * The shell at the start of a command line.
 */
export const makeShell = (location: Location): Shell => {
  return {
    cwd: Option.some(location.cwd),
    locked: HashSet.empty(),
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
 * A command that may change the shell's folder: its program name, its argument words, their texts, and how a word and
 * the variables read there.
 */
interface DirectoryCommand {
  readonly args: readonly Word[];
  readonly argumentOf: (word: Word) => Option.Option<string>;
  readonly lookup: VariableLookup;
  readonly program: string;
  readonly texts: readonly string[];
}

/**
 * The folder the operand of a `cd` or `pushd` names: the home folder without one, the previous folder for `-`. A shell
 * reads `HOME` as any other path, so a relative one is below the folder the shell is in, and an empty one is that
 * folder.
 */
const targetFolder = (shell: Shell, { argumentOf, lookup }: DirectoryCommand, operand: Option.Option<Word>) => {
  return Option.match(operand, {
    onNone: () => {
      return Option.flatMap(lookup('HOME'), (home) => {
        return resolveFrom(shell.cwd, home);
      });
    },
    onSome: (word) => {
      return Option.flatMap(argumentOf(word), (path) => {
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
const directoryOperand = ({ args, texts }: DirectoryCommand) => {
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
 * Whether a command is a `cd` to the home folder, which it names by having no operand, while `HOME` is empty or unset.
 * Bash fails it where `HOME` is unset and zsh does not; neither leaves the folder.
 */
export const isHomelessMove = (command: DirectoryCommand) => {
  if (command.program !== 'cd' || Option.isSome(directoryOperand(command))) {
    return false;
  }

  return Option.contains(command.lookup('HOME'), '');
};

/**
 * The shell after something the walk cannot read moved it (a script it sources, a function that moves): in no folder it
 * knows, before or behind.
 */
export const lostShell = (shell: Shell): Shell => {
  return {
    ...shell,
    cwd: Option.none(),
    previous: Option.none(),
    stack: Array.map(shell.stack, () => {
      return Option.none<string>();
    }),
  };
};

/**
 * The shell a child shell (`sh -c`, a script fed to a shell) starts in: the folder of its parent, without the parent's
 * functions, so that a name the parent knows as one that moves is a program there. It reads neither `export -f`, which
 * hands a function down, nor which variables the parent exported: the child keeps them all.
 */
export const childShell = (shell: Shell): Shell => {
  return {
    ...shell,
    movers: [],
  };
};

/**
 * The shell with functions removed, so that their names no longer move it.
 */
export const withoutFunctions = (shell: Shell, names: Iterable<string>): Shell => {
  const removed = HashSet.fromIterable(names);

  return {
    ...shell,
    movers: Array.filter(shell.movers, (mover) => {
      return !HashSet.has(removed, mover);
    }),
  };
};

/**
 * The shell with a function defined: its name among the movers when it moves the shell, else not.
 */
export const withFunction = (shell: Shell, { moves, name }: { readonly moves: boolean; readonly name: string }): Shell => {
  const without = withoutFunctions(shell, [name]);

  if (!moves) {
    return without;
  }

  return {
    ...without,
    movers: Array.append(without.movers, name),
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
const pushDirectory = (shell: Shell, command: DirectoryCommand, operand: Option.Option<Word>): Shell => {
  const target = Option.match(operand, {
    onNone: () => {
      return Option.flatten(Array.head(shell.stack));
    },
    onSome: () => {
      return targetFolder(shell, command, operand);
    },
  });

  return {
    ...moveTo(shell, target),
    stack: Array.prepend(Option.isSome(operand) ? shell.stack : Array.drop(shell.stack, 1), shell.cwd),
  };
};

/**
 * The builtins that move the shell, which leave it where it was when they fail.
 */
const MOVING = ['cd', 'popd', 'pushd'];

/**
 * Whether a program is a builtin that moves the shell.
 */
export const changesDirectory = (program: string) => {
  return Array.contains(MOVING, program);
};

/**
 * Whether a `cd`, `pushd` or `popd` is written in the form {@link changeDirectory} follows: at most the one folder its
 * operand names, none for `popd`, and no option but those it knows. It follows no other (`cd old new`, `cd -q x`,
 * `pushd +1`), of which bash and zsh each have their own.
 */
export const isPlainMove = ({ program, texts }: Pick<DirectoryCommand, 'program' | 'texts'>) => {
  const [first, ...others] = Array.filter(texts, (text) => {
    return !DIRECTORY_FLAGS.test(text) && text !== '--';
  });

  if (Predicate.isUndefined(first)) {
    return true;
  }

  if (program === 'popd' || OPTION_LIKE.test(first)) {
    return false;
  }

  return Array.isReadonlyArrayEmpty(others);
};

/**
 * The shell after `cd`, `pushd` or `popd`, or nothing for any other command.
 */
export const changeDirectory = (shell: Shell, command: DirectoryCommand) => {
  const operand = directoryOperand(command);

  return Match.value(command.program).pipe(
    Match.when('cd', () => {
      return Option.some(moveTo(shell, targetFolder(shell, command, operand)));
    }),
    Match.when('pushd', () => {
      return Option.some(pushDirectory(shell, command, operand));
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
 * The shell after assignments to its own variables (`DIR=/tmp` alone, or after `export`): a variable whose value the
 * walk cannot know (an appended or element assignment too) is known to be unknown, so that it no longer reads from the
 * starting environment.
 */
export const assignVariables = (shell: Shell, assignments: readonly Assignment[], valueOf: (word: Word) => Option.Option<string>): Shell => {
  return {
    ...shell,
    variables: Array.reduce(assignments, shell.variables, (variables, assignment) => {
      const replaced = !assignment.append && Option.isNone(assignment.subscript);

      return HashMap.set(variables, assignment.name, replaced ? valueOf(assignment.value) : Option.none());
    }),
  };
};
