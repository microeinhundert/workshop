import { Array, Function, Match, Option, Predicate, String } from 'effect';

import { declaredName, isDeclaring, VARIABLE_NAME } from '#src/features/invocation/model/declarations.ts';
import { expandsInText } from '#src/features/invocation/model/expanded-text.ts';
import { maybeForgetful } from '#src/features/invocation/model/possible-shells.ts';
import type { BuiltinCall } from '#src/features/invocation/model/reading.ts';
import { type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { Command, Parameter, SimpleCommand, WordPart } from '#src/features/syntax/model/syntax-tree.ts';
import { commandWords } from '#src/features/syntax/model/traverse.ts';

/**
 * An expansion that assigns its variable a default where it is unset or empty: `${name:=default}`, `${name=default}`.
 */
const ASSIGNING_EXPANSION = /^\$\{[A-Za-z_][A-Za-z0-9_]*:?=/u;

/**
 * The names among the words of a builtin.
 */
const namesAmong = (texts: readonly string[]) => {
  return Array.filter(texts, (text) => {
    return VARIABLE_NAME.test(text);
  });
};

/**
 * The shells after a builtin gave each of the named variables a value (none for an unknown one), and, where one of its
 * words is unknown, may have done so to any variable.
 */
const withNamed = (shell: Shell, { texts, walk }: Pick<BuiltinCall, 'texts' | 'walk'>, value: Option.Option<string>) => {
  const changed = Array.reduce(namesAmong(texts), shell, (current, name) => {
    return withVariable(current, name, value);
  });

  if (!Array.some(texts, expandsInText)) {
    return [changed];
  }

  return maybeForgetful(walk, changed);
};

/**
 * The words of `printf` that name a variable it sets: the one after a leading `-v`.
 */
const printedNames = (texts: readonly string[]) => {
  if (!Option.contains(Array.head(texts), '-v')) {
    return [];
  }

  return Array.take(Array.drop(texts, 1), 1);
};

/**
 * The builtins that set the variables their words name to what the walk cannot know.
 */
const SETTING = ['getopts', 'mapfile', 'read', 'readarray', 'vared'];

/**
 * The words by which a builtin names the variables it changes, among others where it has such words (`-r`); none for a
 * command that changes no variable it names.
 */
const namingTexts = ({ program, texts }: BuiltinCall) => {
  return Match.value(program).pipe(
    Match.when('printf', () => {
      return printedNames(texts);
    }),
    Match.whenOr('unset', ...SETTING, Function.constant(texts)),
    Match.when(isDeclaring, () => {
      return Array.map(texts, declaredName);
    }),
    Match.orElse(Array.empty<string>),
  );
};

/**
 * Whether a builtin may change a variable whose name the walk cannot read (`export "$1=x"`, `read "$NAME"`).
 */
export const hidesName = (call: BuiltinCall) => {
  return Array.some(namingTexts(call), expandsInText);
};

/**
 * The shells after `unset` removes variables, which then read as empty, or after a builtin sets variables to what the
 * walk cannot know (`read`, `mapfile`, `printf -v`); the shell alone after any other command.
 */
export const shellsAfterChange = (shell: Shell, call: BuiltinCall): readonly Shell[] => {
  return Match.value(call.program).pipe(
    Match.when('unset', () => {
      return withNamed(shell, call, Option.some(''));
    }),
    Match.whenOr('printf', ...SETTING, () => {
      return withNamed(
        shell,
        {
          texts: namingTexts(call),
          walk: call.walk,
        },
        Option.none(),
      );
    }),
    Match.orElse(() => {
      return [shell];
    }),
  );
};

/**
 * The parameter expansions of a part that stand outside a substitution, whose script runs in a shell of its own.
 */
const partParameters = (part: Parameter['parts'][number] | WordPart): readonly Parameter[] => {
  return Match.value(part).pipe(
    Match.tag('Parameter', (parameter) => {
      return [parameter, ...Array.flatMap(parameter.parts, partParameters)];
    }),
    Match.tag('Arithmetic', 'DoubleQuoted', ({ parts }) => {
      return Array.flatMap(parts, partParameters);
    }),
    Match.tag('ArrayValue', ({ elements }) => {
      return Array.flatMap(elements, ({ parts }) => {
        return Array.flatMap(parts, partParameters);
      });
    }),
    Match.tag('AnsiCQuoted', 'CommandSubstitution', 'Escaped', 'Literal', 'ProcessSubstitution', 'SingleQuoted', Function.constant([])),
    Match.exhaustive,
  );
};

/**
 * What an arithmetic expression that sets a variable holds: `=` of any kind, `++` or `--`; a comparison holds it too.
 */
const ASSIGNING_ARITHMETIC = /[=]|\+\+|--/u;

/**
 * The arithmetic of a part of a word that may set a variable (`$((i += 1))`, `((i++))`), as the line wrote it.
 */
const assigningTexts = (part: Parameter['parts'][number] | WordPart): readonly string[] => {
  return Match.value(part).pipe(
    Match.tag('Arithmetic', ({ text }) => {
      return Array.filter([text], (expression) => {
        return ASSIGNING_ARITHMETIC.test(expression);
      });
    }),
    Match.tag('DoubleQuoted', ({ parts }) => {
      return Array.flatMap(parts, assigningTexts);
    }),
    Match.tag('ArrayValue', ({ elements }) => {
      return Array.flatMap(elements, ({ parts }) => {
        return Array.flatMap(parts, assigningTexts);
      });
    }),
    Match.tag('AnsiCQuoted', 'CommandSubstitution', 'Escaped', 'Literal', 'Parameter', 'ProcessSubstitution', 'SingleQuoted', Function.constant([])),
    Match.exhaustive,
  );
};

/**
 * The arithmetic among the words a command holds itself that may set a variable, each as the line wrote it.
 */
export const assigningArithmetic = (command: Command) => {
  return Array.flatMap(commandWords(command), ({ parts }) => {
    return Array.flatMap(parts, assigningTexts);
  });
};

/**
 * The parameter expansions among the words a command holds itself, those inside the braces of others too.
 */
export const commandParameters = (command: Command) => {
  return Array.flatMap(commandWords(command), ({ parts }) => {
    return Array.flatMap(parts, partParameters);
  });
};

/**
 * The shell once it expanded the words of a command: a variable that was empty is unknown after an expansion that may
 * have given it a default.
 */
export const shellAfterExpansions = (shell: Shell, command: SimpleCommand, lookup: VariableLookup) => {
  const defaulted = Array.filter(commandParameters(command), ({ name, text }) => {
    return ASSIGNING_EXPANSION.test(text) && Option.exists(lookup(name), Predicate.not(String.isNonEmpty));
  });

  return Array.reduce(defaulted, shell, (current, { name }) => {
    return withVariable(current, name, Option.none());
  });
};
