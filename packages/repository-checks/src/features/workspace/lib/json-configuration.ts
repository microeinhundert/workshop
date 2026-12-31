import { Array, pipe, Predicate, Result, String } from 'effect';

/**
 * A string or a comment, passed over so that a brace inside it does not count, or the group
 * `brace`: one that opens an object and has the object's first property behind it on its line.
 */
const INLINE_OBJECT = /"(?:\\.|[^"\\\n])*"|\/\*[^]*?\*\/|\/\/[^\n]*|(?<brace>\{)(?=[ \t]*[^\s}/])/gu;

/**
 * The lines of a JSON text, counted from 1, that hold an object whose first property is on the line of its brace. The
 * formatter puts each property on a line of its own only where the first one is, so these are the lines it leaves.
 */
export const inlineObjectLines = (text: string): readonly number[] => {
  return pipe(
    String.matchAll(text, INLINE_OBJECT),
    Array.fromIterable,
    Array.filterMap(({ groups, index = 0 }) => {
      if (Predicate.isUndefined(groups?.brace)) {
        return Result.failVoid;
      }

      return Result.succeed(pipe(text, String.slice(0, index), String.split('\n'), Array.length));
    }),
    Array.dedupe,
  );
};
