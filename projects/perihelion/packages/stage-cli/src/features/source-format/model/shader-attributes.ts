import { Array, HashMap, Option, pipe, String, Tuple } from 'effect';

import { openerOf, sourceOf, type SourceText, tokenAt, tokenBefore } from '#src/features/sources/model/source-text.ts';

/**
 * An attribute of a shader, `[numthreads(8, 8, 1)]`, between the offsets it starts at and ends before.
 */
interface Attribute {
  readonly end: number;
  readonly start: number;
}

/**
 * The tokens after which a bracket opens an attribute and not the index
 * of what stands before it; the empty one is the start of the file.
 */
const STATEMENT_ENDS = ['', ';', '{', '}'];

/**
 * A veiled attribute: the statement {@link withVeiledAttributes} makes of one,
 * which clang-format keeps on a line of its own and whose brackets it lays out.
 */
const VEILED = /\bVeiledAttribute(\[[^\n]*\]);/gu;

/**
 * Whether an attribute opens at an index of a shader's code: a square
 * bracket where a statement starts, or after another attribute.
 */
const opensAttribute = (source: SourceText, index: number): boolean => {
  const before = tokenBefore(source, index).text;

  if (tokenAt(source, index).text !== '[') {
    return false;
  }

  if (before !== ']') {
    return Array.contains(STATEMENT_ENDS, before);
  }

  return Option.exists(openerOf(source, index - 1), (opener) => {
    return opensAttribute(source, opener);
  });
};

/**
 * The attribute that opens at an index of a shader's code, none where the token there opens none.
 */
const attributeAt = (source: SourceText, index: number): Option.Option<Attribute> => {
  if (!opensAttribute(source, index)) {
    return Option.none();
  }

  const { start } = tokenAt(source, index);

  return Option.map(HashMap.get(source.closes, index), (close) => {
    return {
      end: tokenAt(source, close).end,
      start,
    };
  });
};

/**
 * A shader's text with each of its attributes written as a statement: clang-format reads one
 * as an attribute or a lambda of C++, writes it onto the line of the function or loop below
 * and takes the brace of the body for the lambda's. {@link withoutAttributeVeils} turns them back.
 */
export const withVeiledAttributes = (file: string, text: string) => {
  const source = sourceOf(file, text);

  const attributes = pipe(
    source.code,
    Array.map((_token, index) => {
      return attributeAt(source, index);
    }),
    Array.getSomes,
  );

  const [last, pieces] = Array.mapAccum(attributes, 0, (from, { end, start }) => {
    return Tuple.make(end, `${String.slice(text, from, start)}VeiledAttribute${String.slice(text, start, end)};`);
  });

  return String.concat(Array.join(pieces, ''), String.slice(text, last));
};

/**
 * A shader's text with the statements of {@link withVeiledAttributes} turned back into attributes.
 */
export const withoutAttributeVeils = (text: string) => {
  return String.replaceAll(text, VEILED, '$1');
};
