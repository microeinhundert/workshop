import { allPipelines, type DoubleQuotedPart, type FileRedirection, fileRedirections, Literal, type Location, type Script, type SimpleCommand, type Word, type WordPart } from '@studio/shell-syntax';
import { Array, Function, Option, pipe, Predicate, Record, RegExp, Result, Schema, String, Tuple } from 'effect';

import { writesFile } from '#src/shared/model/redirection-writes.ts';

/**
 * The quoting and substitution characters a substituted target drops, so the words its substitution prints and the
 * text around it read as one path (`"$(echo .cla)ude/x"` as `echo .claude/x`).
 */
const SUBSTITUTION_PUNCTUATION = /[$()`"'{}]/gu;

/**
 * A file a redirection writes whose path a command or process substitution builds, which the hook cannot tell: the
 * form that writes it and its target's text without {@link SUBSTITUTION_PUNCTUATION}, which a guard matches instead.
 */
export interface SubstitutedWrite {
  readonly form: string;
  readonly text: string;
}

/**
 * Whether a word part is a command or process substitution, or a parameter expansion with an operator after its name
 * (`${d/a/.claude}`, `${d:-.claude}`), whose value the hook cannot tell either, or holds one inside double quotes.
 */
const isSubstitution = (part: DoubleQuotedPart | WordPart): boolean => {
  if (Predicate.isTagged(part, 'DoubleQuoted')) {
    return Array.some(part.parts, isSubstitution);
  }

  if (Predicate.isTagged(part, 'Parameter')) {
    return Array.isReadonlyArrayNonEmpty(part.parts);
  }

  return Predicate.isTagged(part, 'CommandSubstitution') || Predicate.isTagged(part, 'ProcessSubstitution');
};

/**
 * A redirection that writes a file, with the form that writes it.
 */
export interface WritingRedirection extends FileRedirection {
  readonly form: string;
}

/**
 * The redirections of a script that write a file (`writesFile`), each with the form that writes it: in compound
 * commands, substitutions and the scripts of `sh -c` too.
 */
export const writingRedirections = (script: Script, location: Location): readonly WritingRedirection[] => {
  return Array.filterMap(fileRedirections(script, location), (found) => {
    if (!writesFile(found)) {
      return Result.failVoid;
    }

    return Result.succeed({
      ...found,
      form: `a ${found.redirection.operator} redirection`,
    });
  });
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
 * The source text of word parts, the inside of double quotes without the quotes.
 */
const partsText = (parts: readonly (DoubleQuotedPart | WordPart)[]): string => {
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
 * The variable an argument of an assigning builtin assigns and the source text of its value, when a substitution builds
 * the value.
 */
const builtinAssignment = (word: Word): Option.Option<readonly [string, string]> => {
  return pipe(
    Array.head(word.parts),
    Option.filter(Schema.is(Literal)),
    Option.flatMap((first) => {
      return pipe(
        first.text,
        String.match(ASSIGNED_NAME),
        Option.flatMapNullishOr((match) => {
          return match[1];
        }),
        Option.map((name) => {
          return Tuple.make(name, pipe(first.text, String.slice(name.length + 1), String.concat(partsText(Array.drop(word.parts, 1)))));
        }),
      );
    }),
    Option.filter(() => {
      return Array.some(word.parts, isSubstitution);
    }),
  );
};

/**
 * The variables a simple command assigns from a substitution, with the source text of each value: its assignments, or
 * the `name=value` arguments of an assigning builtin (`export d=$(…)`).
 */
const commandAssignments = (command: SimpleCommand): readonly (readonly [string, string])[] => {
  const own = Array.filterMap(command.assignments, ({ name, value }) => {
    if (!Array.some(value.parts, isSubstitution)) {
      return Result.failVoid;
    }

    return Result.succeed(Tuple.make(name, partsText(value.parts)));
  });

  const builtin = Option.exists(Array.head(command.words), (first) => {
    return Array.contains(ASSIGNING_BUILTINS, partsText(first.parts));
  });

  if (!builtin) {
    return own;
  }

  return [
    ...own,
    ...Array.filterMap(Array.drop(command.words, 1), (word) => {
      return Result.fromOption(builtinAssignment(word), Function.constVoid);
    }),
  ];
};

/**
 * The variables a script assigns from a substitution, with the source text of each value.
 */
type SubstitutedVariables = {
  readonly [Name in string]: string;
};

/**
 * The variables a script assigns from a command or process substitution anywhere in it (`d=$(echo .claude)`,
 * `export d=$(…)`), with the source text of each value; a later assignment of the same name replaces an earlier one.
 */
const substitutedVariables = (script: Script): SubstitutedVariables => {
  return Record.fromEntries(
    Array.flatMap(allPipelines(script), ({ commands }) => {
      return Array.flatMap(commands, (command) => {
        if (!Predicate.isTagged(command, 'SimpleCommand')) {
          return [];
        }

        return commandAssignments(command);
      });
    }),
  );
};

/**
 * The names of the variables word parts expand, inside double quotes too.
 */
const expandedNames = (parts: readonly (DoubleQuotedPart | WordPart)[]): readonly string[] => {
  return Array.flatMap(parts, (part) => {
    if (Predicate.isTagged(part, 'DoubleQuoted')) {
      return expandedNames(part.parts);
    }

    if (Predicate.isTagged(part, 'Parameter')) {
      return [part.name];
    }

    return [];
  });
};

/**
 * A redirection target's text with each variable assigned from a substitution (`$d`, `${d}`) replaced by the source
 * text of the substitution, so the target reads as if the substitution were written in it.
 */
const withSubstitutedVariables = (target: string, variables: SubstitutedVariables) => {
  return Array.reduce(Record.toEntries(variables), target, (text, [name, value]) => {
    return pipe(text, String.replaceAll(new globalThis.RegExp(`\\$(?:\\{${RegExp.escape(name)}\\}|${RegExp.escape(name)}(?!\\w))`, 'gu'), value));
  });
};

/**
 * The writing redirections of a script whose target a substitution builds (`> "$(echo .claude)/settings.json"`), also
 * through a variable the script assigned from one (`d=$(echo .claude); … > "$d/settings.json"`), which the hook can no
 * more resolve.
 */
export const substitutedWrites = (script: Script, redirections: readonly WritingRedirection[]): readonly SubstitutedWrite[] => {
  const variables = substitutedVariables(script);

  return Array.filterMap(redirections, ({ form, redirection, target }) => {
    const parts = redirection.target.parts;

    const substituted =
      Array.some(parts, isSubstitution) ||
      Array.some(expandedNames(parts), (name) => {
        return Record.has(variables, name);
      });

    if (!substituted) {
      return Result.failVoid;
    }

    return Result.succeed({
      form,
      text: pipe(withSubstitutedVariables(target, variables), String.replaceAll(SUBSTITUTION_PUNCTUATION, '')),
    });
  });
};
