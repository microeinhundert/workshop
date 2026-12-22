import { Array, Function, HashSet, Option, pipe, String } from 'effect';

import { type CommentBlock, linesOf } from '#src/features/comments/model/comment-block.ts';
import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import type { CommentedSource } from '#src/features/comments/model/commented-source.ts';
import { fileDescription, STANDS_APART } from '#src/features/comments/model/file-description.ts';
import type { SourceText } from '#src/features/comments/model/source-text.ts';

/**
 * A comment that is a name alone and so gives no reason: an article with one or two words (`The booth set.`), the phase
 * of a test, a rule of dashes, or the end of a part.
 */
const LABEL = /^(?:(?:the|an?)(?:\s+[\p{L}'-]+){1,2}\.?|(?:arrange|act|assert|given|when|then|set\s?up|tear\s?down|helpers?|constants?)[.:]?|[-=*~_]{3,}.*|end\s+of\s[^.]*\.?)$/iu;

/**
 * A word as it is compared: in lower case, without the endings of a plural, a possessive or a verb.
 */
const stemOf = (word: string) => {
  return pipe(word, String.toLowerCase, String.replace(/(?:'s|s|ed|ing)$/u, ''));
};

/**
 * The words that say nothing of the code, as they are compared: articles, prepositions and the verbs of what a
 * statement does, which stand in a comment that only reads the statement out.
 */
const EMPTY_WORDS = pipe(
  'a add an and apply as at by calculate call check compute create decrement first for from get if in increment initialize into is it its loop make now of on or return set store the then this to update with',
  String.split(' '),
  Array.map(stemOf),
  HashSet.fromIterable,
);

/**
 * The words of a text, a name in camel case read as the words it is made of, as they are compared.
 */
const wordsOf = (text: string): readonly string[] => {
  return pipe(
    text,
    String.replaceAll(/(?<=[\p{Ll}\d])(?=\p{Lu})/gu, ' '),
    String.matchAll(/\p{L}[\p{L}']*/gu),
    Array.fromIterable,
    Array.map(([word]) => {
      return stemOf(word);
    }),
  );
};

/**
 * A figure or a snippet in backticks, which a comment gives beyond the names of the statement below it.
 */
const FIGURE_OR_CODE = /[\d`]/u;

/**
 * Whether a comment says nothing that the line below it does not spell in its names.
 */
const repeats = (said: string, statement: string) => {
  const told = Array.filter(wordsOf(said), (word) => {
    return !HashSet.has(EMPTY_WORDS, word);
  });

  if (Array.isReadonlyArrayEmpty(told) || FIGURE_OR_CODE.test(said)) {
    return false;
  }

  return pipe(told, Array.difference(wordsOf(statement)), Array.isReadonlyArrayEmpty);
};

/**
 * What is wrong with a comment among the statements of a body, none where a reader has to judge it.
 */
const bodyFault = ({ lines }: SourceText, { line, texts }: CommentBlock): Option.Option<string> => {
  const said = pipe(texts, Array.join(' '), String.trim);
  const below = Option.getOrElse(Array.get(lines, line - 1 + Array.length(texts)), Function.constant(''));

  if (LABEL.test(said)) {
    return Option.some('the comment labels the lines below it: remove it, or name what they do in a function.');
  }

  if (!repeats(said, below)) {
    return Option.none();
  }

  return Option.some('the comment repeats the statement below it: remove it, or say why the statement is there.');
};

/**
 * Whether a comment outside every body labels the declarations below it: an empty line or another comment follows it,
 * so it is no reason of the one statement below.
 */
const labelsDeclarations = ({ text }: SourceText, { end }: CommentBlock) => {
  const after = String.slice(text, end);

  return STANDS_APART.test(after) || /^\s*\//u.test(after);
};

/**
 * Whether a comment stands in the code of a body.
 */
const isInBody = ({ bodies }: CommentedSource, { end, start }: CommentBlock) => {
  return Array.some(bodies, (body) => {
    return body.start <= start && end <= body.end;
  });
};

/**
 * What is wrong with a comment in slashes that documents nothing, none where a reader has to judge it.
 */
const inlineFault = (commented: CommentedSource, block: CommentBlock): Option.Option<string> => {
  if (isInBody(commented, block)) {
    return bodyFault(commented.source, block);
  }

  if (!labelsDeclarations(commented.source, block)) {
    return Option.none();
  }

  return Option.some('the comment labels the declarations below it: remove it, or say it in their doc comments.');
};

/**
 * The offsets of the comments that document a declaration or describe the file.
 */
const documentingOffsets = (commented: CommentedSource): HashSet.HashSet<number> => {
  const docs = Array.map(commented.declarations, ({ doc }) => {
    return doc;
  });

  return pipe(
    [fileDescription(commented), ...docs],
    Array.getSomes,
    Array.map(({ start }) => {
      return start;
    }),
    HashSet.fromIterable,
  );
};

/**
 * The comments in slashes that give no reason, as far as their words and the line below them show it: a label of what
 * follows, and a statement read out. Whether any other gives a reason the code cannot show is a reader's to judge.
 */
export const idleComments = (commented: CommentedSource): readonly CommentFinding[] => {
  const documenting = documentingOffsets(commented);

  return Array.flatMap(commented.blocks, (block) => {
    if (block.form !== 'slashes' || !block.isAlone || HashSet.has(documenting, block.start)) {
      return [];
    }

    const { first, last } = linesOf(block);

    return pipe(
      inlineFault(commented, block),
      Option.map((message): CommentFinding => {
        return {
          fixable: Option.none(),
          line: block.line,
          lines: Array.range(first, last),
          message,
          rule: 'inline-comment',
        };
      }),
      Option.toArray,
    );
  });
};
