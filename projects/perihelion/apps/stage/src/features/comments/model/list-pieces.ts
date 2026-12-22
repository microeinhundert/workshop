import { Array, Option, pipe, Tuple } from 'effect';

import { afterGroup, afterToken } from '#src/features/comments/model/declaration-head.ts';
import { type SourceText, tokenAt } from '#src/features/comments/model/source-text.ts';

/**
 * The index after the item of a list's piece at an index: a group in brackets, a template argument list or a single
 * token.
 */
const afterItem = (source: SourceText, index: number) => {
  if (Array.contains(['(', '[', '{'], tokenAt(source, index).text)) {
    return afterGroup(source, index);
  }

  return afterToken(source, index);
};

/**
 * The top-level tokens between two indexes, by index: a group in brackets is its opening bracket alone.
 */
const topLevel = (source: SourceText, from: number, to: number): readonly number[] => {
  return Array.unfold(from, (index) => {
    if (index >= to) {
      return Option.none();
    }

    return Option.some(Tuple.make(index, afterItem(source, index)));
  });
};

/**
 * The pieces of a list between two indexes, split at its commas: the arguments of a call, the parameters of a function,
 * the enumerators of an enum. Each is its top-level tokens by index.
 */
export const piecesOf = (source: SourceText, from: number, to: number): readonly (readonly [number, ...number[]])[] => {
  const [, numbered] = Array.mapAccum(topLevel(source, from, to), 0, (piece, index) => {
    const isComma = tokenAt(source, index).text === ',';

    return Tuple.make(isComma ? piece + 1 : piece, {
      index,
      isComma,
      piece,
    });
  });

  const kept = Array.filter(numbered, ({ isComma }) => {
    return !isComma;
  });

  if (!Array.isReadonlyArrayNonEmpty(kept)) {
    return [];
  }

  return pipe(
    kept,
    Array.groupWith((first, second) => {
      return first.piece === second.piece;
    }),
    Array.map(
      Array.map(({ index }) => {
        return index;
      }),
    ),
  );
};
