import { Schema } from 'effect';

/**
 * Where a node sits in the text it was parsed from: the offset of its first character and the offset just past its
 * last, in UTF-16 code units, as `String.prototype.slice` takes them.
 */
export class Span extends Schema.TaggedClass<
  Span,
  {
    readonly brand: unique symbol;
  }
>()('Span', {
  end: Schema.Int,
  start: Schema.Int,
}) {}

/**
 * The span from the start of one span to the end of another.
 */
export const spanning = (first: Span, last: Span) => {
  return Span.make({
    end: last.end,
    start: first.start,
  });
};

/**
 * The span that starts and ends at an offset, for a node that holds no text.
 */
export const emptySpanAt = (offset: number) => {
  return Span.make({
    end: offset,
    start: offset,
  });
};
