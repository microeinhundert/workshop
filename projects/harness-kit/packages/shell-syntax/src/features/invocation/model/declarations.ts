import { Array, Function, Option, pipe, Predicate, String } from 'effect';

import { anyOf, maybeForgetful } from '#src/features/invocation/model/possible-shells.ts';
import type { BuiltinCall } from '#src/features/invocation/model/reading.ts';
import { type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import { type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import type { Word } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The builtins that declare variables or functions, and assign the `NAME=value` operands they are given.
 */
const DECLARING = ['declare', 'export', 'local', 'readonly', 'typeset'];

/**
 * The name of a shell variable.
 */
export const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/u;

/**
 * An option of a declaration: a cluster that turns something on (`-gx`) or off (`+x`), or `--`.
 */
const OPTION = /^[-+]/u;

/**
 * An option of a declaration under which bash and zsh assign its operands as they are written: global, read-only,
 * exported, or `--`. Any other (`-p` and `-F` print, `-i` and `-u` change the value, an unknown one fails) may leave
 * the variable as it was.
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
 * An operand of a declaration, `NAME`, `NAME=value` or `NAME+=value`: its word, its name, and whether it assigns and
 * appends.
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
 * The value an operand assigns, read in the shell before: none where it holds an expansion the walk cannot read, or
 * appends to the variable's value.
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
 * What the options of a declaration say of its operands: whether it surely assigns them, and whether it makes them
 * read-only.
 */
interface DeclarationKind {
  readonly certain: boolean;
  readonly locks: boolean;
  readonly lookup: VariableLookup;
}

/**
 * The shell with a name made read-only where the declaration does so.
 */
const lockedBy = (shell: Shell, { locks }: DeclarationKind, name: string): Shell => {
  if (!locks) {
    return shell;
  }

  return {
    ...shell,
    locked: Array.union(shell.locked, [name]),
  };
};

/**
 * The shells after one operand of a declaration of variables: the value assigned, and also the shell as it was, and one
 * where the value is unknown, unless the declaration surely assigns (not to a read-only name, nor under an option it
 * may refuse or print by). An operand whose name the walk cannot read may set any variable.
 */
const declared = (shell: Shell, operand: Operand, kind: DeclarationKind): readonly Shell[] => {
  if (!VARIABLE_NAME.test(operand.name)) {
    return maybeForgetful(shell);
  }

  const kept = lockedBy(shell, kind, operand.name);

  if (!operand.assigns) {
    return [kept];
  }

  const assigned = withVariable(kept, operand.name, assignedValue(operand, kind.lookup));

  if (kind.certain && !Array.contains(shell.locked, operand.name)) {
    return [assigned];
  }

  return anyOf([kept, assigned, withVariable(kept, operand.name, Option.none())]);
};

/**
 * What a declaration's builtin and options say of its operands. A `local` outside a function, which bash refuses, may
 * leave the variable as it was.
 */
const declarationKind = ({ lookup, program }: BuiltinCall, options: readonly string[]): DeclarationKind => {
  const assigning = Array.every(options, (option) => {
    return ASSIGNING_OPTION.test(option);
  });

  const locking = Array.some(options, (option) => {
    return LOCKING_OPTION.test(option);
  });

  return {
    certain: assigning && program !== 'local',
    locks: locking || program === 'readonly',
    lookup,
  };
};

/**
 * The shells after a declaration, read operand by operand; the shell alone for one that names functions.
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

  const kind = declarationKind(call, options);
  const operands = Array.zipWith(Array.drop(call.args, options.length), Array.drop(call.texts, options.length), operandOf);

  return Array.reduce(operands, Array.of(shell), (shells: readonly Shell[], operand) => {
    return anyOf(
      Array.flatMap(shells, (current) => {
        return declared(current, operand, kind);
      }),
    );
  });
};

/**
 * The shells after `export`, `declare`, `typeset`, `local` or `readonly`; none for any other command.
 */
export const shellsAfterDeclaration = (shell: Shell, call: BuiltinCall) => {
  return pipe(
    Option.liftPredicate(call, ({ program }) => {
      return Array.contains(DECLARING, program);
    }),
    Option.map((declaration) => {
      return afterDeclaration(shell, declaration);
    }),
  );
};
