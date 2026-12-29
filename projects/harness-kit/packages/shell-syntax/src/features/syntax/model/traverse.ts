import { Array, Function, Match, MutableList, Option, Predicate, Struct } from 'effect';

import { type AnyRedirection, type ArithmeticPart, type Command, DoubleQuoted, type DoubleQuotedPart, type Heredoc, type Pipeline, type Script, Word, type WordPart } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The scripts a part runs: a command or process substitution's, and those inside double quotes, arithmetic, a
 * parameter expansion's braces and the elements of an array value.
 */
const partScripts = (part: ArithmeticPart | DoubleQuotedPart | WordPart): readonly Script[] => {
  if (Predicate.isTagged(part, 'CommandSubstitution') || Predicate.isTagged(part, 'ProcessSubstitution')) {
    return [part.script];
  }

  if (Predicate.isTagged(part, 'ArrayValue')) {
    return Array.flatMap(part.elements, ({ parts }) => {
      return Array.flatMap(parts, partScripts);
    });
  }

  if (Predicate.isTagged(part, 'DoubleQuoted') || Predicate.isTagged(part, 'Arithmetic') || Predicate.isTagged(part, 'Parameter')) {
    return Array.flatMap(part.parts, partScripts);
  }

  return [];
};

/**
 * The scripts the substitutions of a word run.
 */
export const wordScripts = (word: Word) => {
  return Array.flatMap(word.parts, partScripts);
};

/**
 * The body of an unquoted heredoc as the word the shell expands, its parts in double quotes, which split into no
 * fields; none for a quoted heredoc, whose body stays literal, or one without a body.
 */
const expandedBody = ({ bodySpan, parts, quoted }: Heredoc): readonly Word[] => {
  if (quoted) {
    return [];
  }

  return Array.map(Option.toArray(bodySpan), (span) => {
    return Word.make({
      parts: [
        DoubleQuoted.make({
          parts,
          span,
          translated: false,
        }),
      ],
      span,
    });
  });
};

/**
 * The word a redirection reads: its target, its here-string, or the body of an unquoted heredoc.
 */
export const redirectionWords = (redirection: AnyRedirection): readonly Word[] => {
  return Match.valueTags(redirection, {
    Heredoc: expandedBody,
    HereString: ({ word }) => {
      return [word];
    },
    Redirection: ({ target }) => {
      return [target];
    },
  });
};

/**
 * The words a command holds itself, before its redirections: a simple command's assignment subscripts, values and
 * words, a `for` loop's items, the arithmetic of an arithmetic command and of a C-style `for` header, and a `case`
 * command's word and patterns.
 */
const ownWords = (command: Command): readonly Word[] => {
  return Match.value(command).pipe(
    Match.tag('SimpleCommand', ({ assignments, words }) => {
      const assigned = Array.flatMap(assignments, ({ subscript, value }) => {
        return [...Option.toArray(subscript), value];
      });

      return [...assigned, ...words];
    }),
    Match.tag('For', ({ items }) => {
      return Option.getOrElse(items, Function.constant([]));
    }),
    Match.tag('ArithmeticCommand', ({ expression }) => {
      return [expression];
    }),
    Match.tag('ArithmeticFor', ({ header }) => {
      return [header];
    }),
    Match.tag('Case', ({ arms, subject }) => {
      return [subject, ...Array.flatMap(arms, Struct.get('patterns'))];
    }),
    Match.tag('FunctionDefinition', 'Group', 'If', 'Loop', 'Subshell', Function.constant([])),
    Match.exhaustive,
  );
};

/**
 * The words a command holds itself, outside the scripts it nests: its own words and the words of its redirections.
 */
export const commandWords = (command: Command): readonly Word[] => {
  if (Predicate.isTagged(command, 'FunctionDefinition')) {
    return [];
  }

  return [...ownWords(command), ...Array.flatMap(command.redirections, redirectionWords)];
};

/**
 * The scripts a compound command runs, in the order they appear; none for a simple command.
 */
export const commandScripts = (command: Command): readonly Script[] => {
  return Match.value(command).pipe(
    Match.tag('ArithmeticFor', 'For', 'FunctionDefinition', 'Group', 'Subshell', ({ body }) => {
      return [body];
    }),
    Match.tag('Loop', ({ body, condition }) => {
      return [condition, body];
    }),
    Match.tag('If', ({ branches, otherwise }) => {
      return [
        ...Array.flatMap(branches, ({ body, condition }) => {
          return [condition, body];
        }),
        ...Option.toArray(otherwise),
      ];
    }),
    Match.tag('Case', ({ arms }) => {
      return Array.map(arms, Struct.get('body'));
    }),
    Match.tag('ArithmeticCommand', 'SimpleCommand', Function.constant([])),
    Match.exhaustive,
  );
};

/**
 * The scripts a command nests: those of the substitutions in its words, then those of its body.
 */
export const nestedScripts = (command: Command) => {
  return [...Array.flatMap(commandWords(command), wordScripts), ...commandScripts(command)];
};

/**
 * Adds every pipeline of a script and of the scripts it nests to those found.
 */
const collectPipelines = ({ statements }: Script, found: MutableList.MutableList<Pipeline>) => {
  const pipelines = Array.flatMap(statements, ({ body }) => {
    return body.pipelines;
  });

  Array.forEach(pipelines, (pipeline) => {
    MutableList.append(found, pipeline);
    Array.forEach(Array.flatMap(pipeline.commands, nestedScripts), (script) => {
      collectPipelines(script, found);
    });
  });
};

/**
 * Every pipeline of a script and of the scripts it nests, in the order they appear. They are collected in one list, so
 * that a script nested deeply is not copied once for each level.
 */
export const allPipelines = (script: Script): readonly Pipeline[] => {
  const found = MutableList.make<Pipeline>();

  collectPipelines(script, found);

  return MutableList.toArray(found);
};
