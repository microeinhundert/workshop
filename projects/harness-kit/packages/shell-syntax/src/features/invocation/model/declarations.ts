import { Array, Function, Option, pipe, String } from 'effect';

import { exporting, exportingAll } from '#src/features/invocation/model/child-shell.ts';
import { type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import { type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import type { Word } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The builtins that declare variables or functions: they assign the `NAME=value` operands they are given, and export
 * them with `export` or the `-x` option.
 */
const DECLARING = ['declare', 'export', 'local', 'readonly', 'typeset'];

/**
 * The name of a shell variable or function.
 */
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/u;

/**
 * A cluster of options that turns something on (`-fx`), which the walk reads; one that turns it off (`+x`, `export -n`)
 * is left unread, so that a name once exported stays exported, and a child shell sees more of the parent, never less.
 */
const ON_OPTIONS = /^-[A-Za-z]+$/u;

/**
 * A builtin's call as the walk reads it: its name, its argument words and their texts.
 */
export interface BuiltinCall {
  readonly args: readonly Word[];
  readonly program: string;
  readonly texts: readonly string[];
}

/**
 * What a declaration does, as the walk reads it: whether it exports, whether it names functions, and its operands.
 */
interface Declaration {
  readonly exports: boolean;
  readonly functions: boolean;
  readonly operands: readonly Word[];
}

/**
 * The options and operands of a declaration's arguments: the option clusters before its first operand.
 */
const declarationOf = ({ args, program, texts }: BuiltinCall): Declaration => {
  const optionCount = pipe(
    Array.findFirstIndex(texts, (text) => {
      return !pipe(text, String.startsWith('-')) && !pipe(text, String.startsWith('+'));
    }),
    Option.getOrElse(Function.constant(texts.length)),
  );

  const options = Array.filter(Array.take(texts, optionCount), (text) => {
    return ON_OPTIONS.test(text);
  });

  return {
    exports: program === 'export' || Array.some(options, String.includes('x')),
    functions: Array.some(options, String.includes('f')),
    operands: Array.drop(args, optionCount),
  };
};

/**
 * The shell with the names a declaration exports handed to child shells; nothing changes for one that does not export.
 */
const exportedBy = (shell: Shell, { exports, functions }: Omit<Declaration, 'operands'>, names: readonly string[]) => {
  if (!exports) {
    return shell;
  }

  return exporting(shell, names, {
    functions,
  });
};

/**
 * How an operand of a declaration of variables names its variable: the text before its `=` (all of it without one),
 * whether it assigns and whether it appends (`+=`).
 */
const operandName = (written: string) => {
  const equals = String.indexOf(written, '=');

  const before = Option.match(equals, {
    onNone: Function.constant(written),
    onSome: (index) => {
      return pipe(written, String.slice(0, index));
    },
  });

  return {
    appends: String.endsWith(before, '+'),
    assigns: Option.isSome(equals),
    name: String.replace(before, /\+$/u, ''),
  };
};

/**
 * The value an operand `NAME=value` assigns, read in the shell before: none where it holds an expansion the walk cannot
 * read, or appends to the variable's value.
 */
const assignedValue = (word: Word, lookup: VariableLookup, appends: boolean) => {
  return pipe(
    wordValue(word, lookup),
    Option.filter(() => {
      return !appends;
    }),
    Option.flatMap((expanded) => {
      return Option.map(String.indexOf(expanded, '='), (index) => {
        return pipe(expanded, String.slice(index + 1));
      });
    }),
  );
};

/**
 * One operand of a declaration of variables, with what the walk needs to read it.
 */
interface DeclaredOperand {
  readonly exports: boolean;
  readonly lookup: VariableLookup;
  readonly word: Word;
}

/**
 * The shell after one `NAME=value` or `NAME` operand of a declaration of variables: the value assigned and the name
 * exported where the declaration exports. An operand whose name the walk cannot read (`"$N=x"`, `a[0]=x`) may export
 * anything, so the shell then hands everything to a child shell.
 */
const declaredVariable = (shell: Shell, { exports, lookup, word }: DeclaredOperand): Shell => {
  const { appends, assigns, name } = operandName(wordText(word));

  if (!NAME.test(name)) {
    return exportingAll(shell);
  }

  const exported = exportedBy(
    shell,
    {
      exports,
      functions: false,
    },
    [name],
  );

  if (!assigns) {
    return exported;
  }

  return withVariable(exported, name, assignedValue(word, lookup, appends));
};

/**
 * The shell after a declaration of functions (`export -f`, `declare -fx`): their names handed to child shells where it
 * exports them, or everything where the walk cannot read a name.
 */
const declaredFunctions = (shell: Shell, { exports, operands }: Declaration) => {
  const names = Array.map(operands, wordText);

  const readable = Array.every(names, (name) => {
    return NAME.test(name);
  });

  if (!readable) {
    return exportingAll(shell);
  }

  return exportedBy(
    shell,
    {
      exports,
      functions: true,
    },
    names,
  );
};

/**
 * The shell after `export`, `declare`, `typeset`, `local` or `readonly`: the variables it assigns set, the names it
 * exports (functions with `-f`) handed to child shells; nothing for any other command.
 */
export const shellAfterDeclaration = (shell: Shell, lookup: VariableLookup, call: BuiltinCall) => {
  return pipe(
    Option.liftPredicate(call.program, (name) => {
      return Array.contains(DECLARING, name);
    }),
    Option.map(() => {
      const declaration = declarationOf(call);

      if (declaration.functions) {
        return declaredFunctions(shell, declaration);
      }

      return Array.reduce(declaration.operands, shell, (current, word) => {
        return declaredVariable(current, {
          exports: declaration.exports,
          lookup,
          word,
        });
      });
    }),
  );
};

/**
 * Whether a word `set` is given may turn on `-a`: a cluster holding it (`-ea`), or `allexport` (`-o allexport`,
 * `-euo allexport`).
 */
const turnsOnAllExport = (text: string) => {
  if (text !== 'allexport') {
    return ON_OPTIONS.test(text) && String.includes(text, 'a');
  }

  return true;
};

/**
 * The shell after `set` turns on `-a` or `-o allexport`, which exports every variable and function the line assigns
 * from then on; nothing for any other command. Every word before `--` counts, an argument of `-o` or a positional one
 * included, since reading too much only hands more to a child shell.
 */
export const shellAfterSet = (shell: Shell, { program, texts }: BuiltinCall) => {
  const options = Array.takeWhile(texts, (text) => {
    return text !== '--';
  });

  return Option.map(
    Option.liftPredicate(shell, () => {
      return program === 'set' && Array.some(options, turnsOnAllExport);
    }),
    exportingAll,
  );
};
