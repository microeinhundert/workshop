import { allPipelines, type DoubleQuotedPart, type Literal, type Script, type SimpleCommand, type Word, type WordPart } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Record, String } from 'effect';

/**
 * Whether a word part is unquoted text.
 */
const isLiteral = (node: WordPart): node is Literal => {
  return Predicate.isTagged(node, 'Literal');
};

/**
 * The builtins whose `name=value` arguments assign variables of the shell, as an assignment before a command does.
 */
const ASSIGNING_BUILTINS = ['declare', 'export', 'local', 'readonly', 'typeset'];

/**
 * The name an assigning builtin's argument (`d=$(…)` of `export d=$(…)`) assigns, before its `=`.
 */
const ASSIGNED_NAME = /^([A-Za-z_]\w*)=/u;

/**
 * A variable a text references: `$name`, `${name…}`, a length `${#name}` or an indirection `${!name}`.
 */
const VARIABLE_REFERENCE = /\$\{?[#!]?([A-Za-z_]\w*)/gu;

/**
 * An indirection, `${!name}`, which reads whatever variable `name` names.
 */
const INDIRECTION = /\$\{!/u;

/**
 * Values of variables by name.
 */
export type Variables = {
  readonly [Name in string]: string;
};

/**
 * A variable a command line assigns: its name, the source text of its value, whether a command or process
 * substitution builds the value, and whether it sets one element of an array (`a[1]=x`), which leaves the rest of the
 * variable as it was.
 */
export interface LineAssignment {
  readonly element: boolean;
  readonly name: string;
  readonly substituted: boolean;
  readonly text: string;
}

/**
 * Whether a word part is a command or process substitution, or holds one inside double quotes or an element of an
 * array value; every kind of part is named, so that a new one fails the type check instead of reading as text.
 */
export const isSubstitution = (part: DoubleQuotedPart | WordPart): boolean => {
  return Match.value(part).pipe(
    Match.tag('DoubleQuoted', ({ parts }) => {
      return Array.some(parts, isSubstitution);
    }),
    Match.tag('ArrayValue', ({ elements }) => {
      return Array.some(elements, ({ parts }) => {
        return Array.some(parts, isSubstitution);
      });
    }),
    Match.tag('CommandSubstitution', 'ProcessSubstitution', Function.constTrue),
    Match.tag('AnsiCQuoted', 'Arithmetic', 'Escaped', 'Literal', 'Parameter', 'SingleQuoted', Function.constFalse),
    Match.exhaustive,
  );
};

/**
 * The source text of word parts, the inside of double quotes without the quotes.
 */
export const partsText = (parts: readonly (DoubleQuotedPart | WordPart)[]): string => {
  return Array.join(
    Array.map(parts, (part) => {
      if (Predicate.isTagged(part, 'DoubleQuoted')) {
        return partsText(part.parts);
      }

      return part.text;
    }),
    '',
  );
};

/**
 * The variable an argument of an assigning builtin assigns (`d=…` of `export d=…`), with its value.
 */
const builtinAssignment = (word: Word): Option.Option<LineAssignment> => {
  return pipe(
    Array.head(word.parts),
    Option.filter(isLiteral),
    Option.flatMap((first) => {
      return pipe(
        first.text,
        String.match(ASSIGNED_NAME),
        Option.flatMapNullishOr((match) => {
          return match[1];
        }),
        Option.map((name): LineAssignment => {
          return {
            element: false,
            name,
            substituted: Array.some(word.parts, isSubstitution),
            text: pipe(first.text, String.slice(name.length + 1), String.concat(partsText(Array.drop(word.parts, 1)))),
          };
        }),
      );
    }),
  );
};

/**
 * The variables a simple command assigns: its assignments, and the `name=value` arguments of an assigning builtin.
 */
const commandAssignments = (command: SimpleCommand): readonly LineAssignment[] => {
  const own = Array.map(command.assignments, ({ name, subscript, value }): LineAssignment => {
    return {
      element: Option.isSome(subscript),
      name,
      substituted: Array.some(value.parts, isSubstitution),
      text: partsText(value.parts),
    };
  });

  const builtin = Option.exists(Array.head(command.words), (first) => {
    return Array.contains(ASSIGNING_BUILTINS, partsText(first.parts));
  });

  if (!builtin) {
    return own;
  }

  return [...own, ...pipe(command.words, Array.drop(1), Array.map(builtinAssignment), Array.getSomes)];
};

/**
 * Every variable a script assigns, anywhere in it, in the order it assigns them.
 */
export const lineAssignments = (script: Script): readonly LineAssignment[] => {
  return Array.flatMap(allPipelines(script), ({ commands }) => {
    return Array.flatMap(commands, (command) => {
      if (!Predicate.isTagged(command, 'SimpleCommand')) {
        return [];
      }

      return commandAssignments(command);
    });
  });
};

/**
 * The values of some assignments by name, as text a guard scans for what a variable may hold: a later assignment of a
 * name replaces an earlier one, but an element assignment (`a[1]=x`) adds its value to the one before, which `$a` (the
 * array's first element) may still be.
 */
export const assignedValues = (assignments: readonly LineAssignment[]): Variables => {
  const names = Array.dedupe(
    Array.map(assignments, ({ name }) => {
      return name;
    }),
  );

  return Record.fromEntries(
    Array.map(names, (name) => {
      const own = Array.filter(assignments, (assignment) => {
        return assignment.name === name;
      });

      const whole = Option.getOrElse(
        Array.findLastIndex(own, ({ element }) => {
          return !element;
        }),
        Function.constant(0),
      );

      const texts = Array.map(Array.drop(own, whole), ({ text }) => {
        return text;
      });

      return [name, Array.join(texts, ' ')];
    }),
  );
};

/**
 * The names of the variables a text references.
 */
export const referencedNames = (text: string) => {
  return pipe(
    text,
    String.matchAll(VARIABLE_REFERENCE),
    Array.fromIterable,
    Array.map((match) => {
      return match[1] ?? '';
    }),
  );
};

/**
 * The values a text may expand to of the variables it references, whatever follows their names; every value when it
 * holds an indirection, which may read any variable.
 */
export const referencedValues = (text: string, variables: Variables): readonly string[] => {
  if (INDIRECTION.test(text)) {
    return Record.values(variables);
  }

  return Array.getSomes(
    Array.map(referencedNames(text), (name) => {
      return Record.get(variables, name);
    }),
  );
};
