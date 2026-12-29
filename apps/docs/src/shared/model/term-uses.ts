import { Array, Option, Order, pipe, String } from 'effect';

import type { GlossaryTerm } from '#src/shared/model/glossary.ts';

/**
 * What stands before a word that no longer word and no hyphenated name holds.
 */
const WORD_START = /(?<![\w-])/u.source;

/**
 * What stands after such a word.
 */
const WORD_END = /(?![\w-])/u.source;

/**
 * What stands before a word that starts no sentence: a text's first word and
 * the word after a stop have a capital whether they are the term or not.
 */
const INSIDE_SENTENCE = /(?<!(?:^|[.:?!])\s*)/u.source;

/**
 * The pattern of a term's other letters with its plural: `olic(?:y|ies)`, `ouch(?:es)?`, `tacks?`.
 */
const pluralForms = (rest: string) => {
  if (pipe(rest, String.endsWith('y'))) {
    return `${RegExp.escape(pipe(rest, String.slice(0, -1)))}(?:y|ies)`;
  }

  if (pipe(rest, String.endsWith('ch'))) {
    return `${RegExp.escape(rest)}(?:es)?`;
  }

  return `${RegExp.escape(rest)}s?`;
};

/**
 * Whether the docs link a term only where it has its capital.
 */
const needsCapital = ({ place }: GlossaryTerm) => {
  return place === 'with a capital';
};

/**
 * The pattern of a term or its plural with a capital, and with a small first letter too where the docs link it so.
 */
const wordsPattern = (term: GlossaryTerm) => {
  const first = pipe(term.name, String.slice(0, 1));
  const upper = RegExp.escape(String.toUpperCase(first));
  const rest = pluralForms(pipe(term.name, String.slice(1)));

  if (needsCapital(term)) {
    return String.concat(upper, rest);
  }

  return `(?:${upper}|${RegExp.escape(String.toLowerCase(first))})${rest}`;
};

/**
 * The pattern of what stands before a term's use.
 */
const startPattern = (term: GlossaryTerm) => {
  if (needsCapital(term)) {
    return String.concat(INSIDE_SENTENCE, WORD_START);
  }

  return WORD_START;
};

/**
 * The pattern of a term's uses in a text. A term that is linked with a capital alone
 * is one only where the capital says so: not where any word would have one.
 */
const usePattern = (term: GlossaryTerm) => {
  const pattern = pipe(startPattern(term), String.concat(wordsPattern(term)), String.concat(WORD_END));

  return new RegExp(pattern, 'u');
};

/**
 * One use of a term in a text: where it starts, the words used and the term.
 */
export interface TermUse {
  readonly index: number;
  readonly term: GlossaryTerm;
  readonly words: string;
}

/**
 * The first use of any of the terms in a text, the longest one where two start at the same word.
 */
export const firstUse = (text: string, terms: readonly GlossaryTerm[]) => {
  const uses = Array.flatMap(terms, (term) => {
    return pipe(
      text,
      String.match(usePattern(term)),
      Option.map((found): TermUse => {
        return {
          index: found.index ?? 0,
          term,
          words: found[0],
        };
      }),
      Option.toArray,
    );
  });

  return pipe(
    uses,
    Array.sort(
      Order.Struct({
        index: Order.Number,
        words: Order.flip(Order.mapInput(Order.Number, String.length)),
      }),
    ),
    Array.head,
  );
};

/**
 * The term a text names and says nothing else, as the first cell of a table of words does.
 */
export const termNamedBy = (text: string, terms: readonly GlossaryTerm[]) => {
  return Array.findFirst(terms, (term) => {
    const pattern = `^${wordsPattern(term)}$`;

    return new RegExp(pattern, 'u').test(text);
  });
};
