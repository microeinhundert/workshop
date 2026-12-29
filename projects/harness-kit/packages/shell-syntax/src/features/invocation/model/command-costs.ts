import { Array, Function, Match, Number, Option, Struct } from 'effect';

import type { Span } from '#src/features/syntax/model/span.ts';
import type { AnyRedirection, ArithmeticPart, Command, DoubleQuotedPart, SimpleCommand, Word, WordPart } from '#src/features/syntax/model/syntax-tree.ts';
import { commandScripts, commandWords, redirectionWords } from '#src/features/syntax/model/traverse.ts';

/**
 * What walking a command costs beside its text, in the units of the walk's meter.
 */
const COMMAND_COST = 300;

/**
 * What a word, an assignment or a redirection of a command costs beside
 * its characters: read as a text and as a value, taken apart and kept.
 */
const WORD_COST = 100;

/**
 * What a part of a word costs beside its characters, an expansion, an escape or a quoted text: it is read as a text, as
 * a value, for what it may assign and for where the shells split it or read it apart, about two microseconds together.
 */
const PART_COST = 60;

/**
 * What a character of a command costs: its words are made, joined and tested.
 */
const TEXT_COST = 3;

/**
 * What a character of a function's body costs its definition, which looks through every command of the body, those of
 * the definitions it nests included, for one that moves the shell.
 */
const DEFINED_COST = 12;

/**
 * The number of characters a span holds.
 */
const lengthOf = ({ end, start }: Span) => {
  return end - start;
};

/**
 * How many parts a part of a word is, itself and those inside it, outside the scripts it nests.
 */
const partCount = (part: ArithmeticPart | DoubleQuotedPart | WordPart): number => {
  return Match.value(part).pipe(
    Match.tag('Arithmetic', 'DoubleQuoted', 'Parameter', ({ parts }) => {
      return 1 + Number.sumAll(Array.map(parts, partCount));
    }),
    Match.tag('ArrayValue', ({ elements }) => {
      const parts = Array.flatMap(elements, Struct.get('parts'));

      return 1 + Number.sumAll(Array.map(parts, partCount));
    }),
    Match.tag('AnsiCQuoted', 'CommandSubstitution', 'Escaped', 'Literal', 'ProcessSubstitution', 'SingleQuoted', Function.constant(1)),
    Match.exhaustive,
  );
};

/**
 * What the parts of some words cost: every one past the first of its word, which the word itself counts.
 */
const partsCost = (words: readonly Word[]) => {
  return (
    PART_COST *
    Number.sumAll(
      Array.map(words, ({ parts }) => {
        return Number.max(0, Number.sumAll(Array.map(parts, partCount)) - 1);
      }),
    )
  );
};

/**
 * The spans a redirection stands in: its own, and that of the body of a heredoc.
 */
const redirectionSpans = (redirection: AnyRedirection): readonly Span[] => {
  return Match.valueTags(redirection, {
    Heredoc: ({ bodySpan, span }) => {
      return [span, ...Option.toArray(bodySpan)];
    },
    HereString: ({ span }) => {
      return [span];
    },
    Redirection: ({ span }) => {
      return [span];
    },
  });
};

/**
 * What some spans of text cost.
 */
const textCost = (spans: readonly Span[]) => {
  return TEXT_COST * Number.sumAll(Array.map(spans, lengthOf));
};

/**
 * What the redirections of a command cost each shell that reads them.
 */
export const redirectionsCost = (redirections: readonly AnyRedirection[]) => {
  return WORD_COST * redirections.length + partsCost(Array.flatMap(redirections, redirectionWords)) + textCost(Array.flatMap(redirections, redirectionSpans));
};

/**
 * What a simple command costs each shell it is walked from, which reads all of its text again.
 */
export const simpleCommandCost = ({ assignments, redirections, span, words }: SimpleCommand) => {
  const subscripts = Array.flatMap(assignments, ({ subscript }) => {
    return Option.toArray(subscript);
  });

  const own = [...subscripts, ...Array.map(assignments, Struct.get('value')), ...words];

  return COMMAND_COST + WORD_COST * own.length + partsCost(own) + textCost([span]) + redirectionsCost(redirections);
};

/**
 * What a compound command costs beside the commands it nests and what each shell reads of it
 * (`redirectionsCost`), which cost their own: the words it holds itself, the items of a `for`, the
 * patterns of a `case`, and each script it may run; for the definition of a function, its text.
 */
export const compoundCost = (command: Exclude<Command, SimpleCommand>) => {
  return Match.value(command).pipe(
    Match.tag('FunctionDefinition', ({ span }) => {
      return COMMAND_COST + DEFINED_COST * lengthOf(span);
    }),
    Match.tag('ArithmeticCommand', 'ArithmeticFor', 'Case', 'For', 'Group', 'If', 'Loop', 'Subshell', (compound) => {
      const words = commandWords(compound);

      return COMMAND_COST * (1 + commandScripts(compound).length) + WORD_COST * words.length + partsCost(words) + textCost(Array.map(words, Struct.get('span')));
    }),
    Match.exhaustive,
  );
};
