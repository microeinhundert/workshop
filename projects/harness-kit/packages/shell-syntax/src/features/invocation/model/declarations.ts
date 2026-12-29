import { Array, Function, HashSet, Option, pipe, Predicate, String, Struct } from 'effect';

import { anyOf, maybeForgetful } from '#src/features/invocation/model/possible-shells.ts';
import type { BuiltinCall, Walk } from '#src/features/invocation/model/reading.ts';
import { type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import { type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import type { Word } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The builtins that declare variables or functions, and assign the `NAME=value` operands they are given.
 */
const DECLARING = ['declare', 'export', 'local', 'readonly', 'typeset'];

/**
 * Whether a program is a builtin that declares variables or functions.
 */
export const isDeclaring = (program: string) => {
  return Array.contains(DECLARING, program);
};

/**
 * The name of a shell variable.
 */
export const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/u;

/**
 * What an operand of a declaration (`NAME`, `NAME=value`) names its variable by: its text up to the `=`.
 */
export const declaredName = (text: string) => {
  return pipe(text, String.split('='), Array.headNonEmpty);
};

/**
 * An option of a declaration: a cluster that turns something on (`-gx`) or off (`+x`), or `--`.
 */
const OPTION = /^[-+]/u;

/**
 * An option of a declaration under which bash and zsh assign its operands as they are
 * written: global, read-only, exported, or `--`. Any other (`-p` and `-F` print, `-i`
 * and `-u` change the value, an unknown one fails) may leave the variable as it was.
 */
const ASSIGNING_OPTION = /^(?:[-+][grx]+|--)$/u;

/**
 * An option that makes the names of a declaration read-only.
 */
const LOCKING_OPTION = /^-[A-Za-z]*r/u;

/**
 * An option that makes a declaration name functions instead of variables.
 */
const FUNCTION_OPTION = /^-[A-Za-z]*f/u;

/**
 * The unquoted start of a `NAME=~` operand, whose tilde a declaration expands as an assignment does.
 */
const ASSIGNED_TILDE = /^[A-Za-z_][A-Za-z0-9_]*=~(?=\/|$)/u;

/**
 * An operand of a declaration, `NAME`, `NAME=value` or `NAME+=value`:
 * its word, its name, and whether it assigns and appends.
 */
interface Operand {
  readonly appends: boolean;
  readonly assigns: boolean;
  readonly name: string;
  readonly word: Word;
}

/**
 * How an operand names its variable, read from its text with the values the walk knows (`"$N=x"`).
 */
const operandOf = (word: Word, text: string): Operand => {
  const equals = String.indexOf(text, '=');

  const before = Option.match(equals, {
    onNone: Function.constant(text),
    onSome: (index) => {
      return pipe(text, String.slice(0, index));
    },
  });

  return {
    appends: String.endsWith(before, '+'),
    assigns: Option.isSome(equals),
    name: String.replace(before, /\+$/u, ''),
    word,
  };
};

/**
 * Whether the value of an operand starts with an unquoted tilde.
 */
const assignsTilde = ({ parts }: Word) => {
  return Option.exists(Array.head(parts), (first) => {
    return Predicate.isTagged(first, 'Literal') && ASSIGNED_TILDE.test(first.text);
  });
};

/**
 * The value an operand assigns, read in the shell before: none where it holds
 * an expansion the walk cannot read, or appends to the variable's value.
 */
const assignedValue = ({ appends, word }: Operand, lookup: VariableLookup) => {
  const value = pipe(
    Option.liftPredicate(word, () => {
      return !appends;
    }),
    Option.flatMap((operand) => {
      return wordValue(operand, lookup);
    }),
    Option.flatMap((expanded) => {
      return Option.map(String.indexOf(expanded, '='), (index) => {
        return pipe(expanded, String.slice(index + 1));
      });
    }),
  );

  if (!assignsTilde(word)) {
    return value;
  }

  return Option.zipWith(lookup('HOME'), value, (home, path) => {
    return String.concat(home, pipe(path, String.slice(1)));
  });
};

/**
 * The value a `NAME=value` word gives its variable, a leading `~` of the value expanded as bash expands it; `text` is
 * the word as the walk reads it. None where the walk cannot know the value.
 */
export const givenValue = (word: Word, text: string, lookup: VariableLookup) => {
  return assignedValue(operandOf(word, text), lookup);
};

/**
 * What the options of a declaration say of its operands: whether it surely assigns them, and whether it makes them
 * read-only; and how the variables read there, and the walk that came to it.
 */
interface DeclarationKind {
  readonly certain: boolean;
  readonly locks: boolean;
  readonly lookup: VariableLookup;
  readonly walk: Walk;
}

/**
 * The shell with the names of the operands made read-only where the declaration does so.
 */
const lockedBy = (shell: Shell, operands: readonly Operand[], { locks }: DeclarationKind): Shell => {
  if (!locks) {
    return shell;
  }

  return {
    ...shell,
    locked: HashSet.union(shell.locked, HashSet.fromIterable(Array.map(operands, Struct.get('name')))),
  };
};

/**
 * The shell with every given operand's variable set to the value the function reads from it.
 */
const withValues = (shell: Shell, operands: readonly Operand[], valueOf: (operand: Operand) => Option.Option<string>) => {
  return Array.reduce(operands, shell, (current, operand) => {
    return withVariable(current, operand.name, valueOf(operand));
  });
};

/**
 * The shells after the operands of a declaration whose names the walk reads: every value assigned,
 * and, unless the declaration surely assigns (not to a read-only name, nor under an option it may
 * refuse or print by), also none assigned and every one unknown. The operands are taken together,
 * so that a declaration of many names leaves no more shells than one of a single name.
 */
const declared = (shell: Shell, operands: readonly Operand[], kind: DeclarationKind): readonly Shell[] => {
  const kept = lockedBy(shell, operands, kind);
  const assigning = Array.filter(operands, Struct.get('assigns'));

  const assigned = withValues(kept, assigning, (operand) => {
    return assignedValue(operand, kind.lookup);
  });

  const refusable = Array.some(assigning, ({ name }) => {
    return HashSet.has(shell.locked, name);
  });

  if (kind.certain && !refusable) {
    return [assigned];
  }

  return anyOf(kind.walk, [kept, assigned, withValues(kept, assigning, Option.none)]);
};

/**
 * What a declaration's builtin and options say of its operands. A `local`
 * outside a function, which bash refuses, may leave the variable as it was.
 */
const declarationKind = ({ lookup, program, walk }: BuiltinCall, options: readonly string[]): DeclarationKind => {
  const plain = Array.every(options, (option) => {
    return ASSIGNING_OPTION.test(option);
  });

  const locking = Array.some(options, (option) => {
    return LOCKING_OPTION.test(option);
  });

  return {
    certain: plain && program !== 'local',
    locks: locking || program === 'readonly',
    lookup,
    walk,
  };
};

/**
 * The shells after the operands of a declaration of variables;
 * one whose name the walk cannot read may set any variable.
 */
const afterOperands = (shell: Shell, operands: readonly Operand[], kind: DeclarationKind): readonly Shell[] => {
  const named = Array.filter(operands, ({ name }) => {
    return VARIABLE_NAME.test(name);
  });

  const shells = declared(shell, named, kind);

  if (named.length === operands.length) {
    return shells;
  }

  return anyOf(
    kind.walk,
    Array.flatMap(shells, (declaring) => {
      return maybeForgetful(kind.walk, declaring);
    }),
  );
};

/**
 * The shells after a declaration; the shell alone for one that names functions.
 */
const afterDeclaration = (shell: Shell, call: BuiltinCall): readonly Shell[] => {
  const options = Array.takeWhile(call.texts, (text) => {
    return OPTION.test(text);
  });

  const declaresFunctions = Array.some(options, (option) => {
    return FUNCTION_OPTION.test(option);
  });

  if (declaresFunctions) {
    return [shell];
  }

  const operands = Array.zipWith(Array.drop(call.args, options.length), Array.drop(call.texts, options.length), operandOf);

  return afterOperands(shell, operands, declarationKind(call, options));
};

/**
 * The shells after `export`, `declare`, `typeset`, `local` or `readonly`; none for any other command.
 */
export const shellsAfterDeclaration = (shell: Shell, call: BuiltinCall) => {
  return pipe(
    Option.liftPredicate(call, ({ program }) => {
      return isDeclaring(program);
    }),
    Option.map((declaration) => {
      return afterDeclaration(shell, declaration);
    }),
  );
};
