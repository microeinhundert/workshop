import { Array, Function, Number, pipe, Predicate, Struct } from 'effect';

/**
 * A part of an image: how large it is, and what it draws once it knows its upper left corner, as SVG.
 */
export interface Piece {
  readonly draw: (left: number, top: number) => string;
  readonly height: number;
  readonly width: number;
}

/**
 * The room around a piece.
 */
interface Room {
  readonly above?: number;
  readonly below?: number;
  readonly beside?: number;
}

/**
 * How to set pieces in rows.
 */
interface Rows {
  readonly gap: number;
  readonly isSpread: boolean;
  readonly rowGap: number;
  readonly width: number;
}

/**
 * The widths of pieces side by side, without the gaps.
 */
const widthsOf = (pieces: readonly Piece[]) => {
  return Number.sumAll(Array.map(pieces, Struct.get('width')));
};

/**
 * The largest of some lengths.
 */
export const largestOf = (lengths: readonly number[]) => {
  return Array.reduce(lengths, 0, Number.max);
};

/**
 * A piece with room around it.
 */
export const withRoom: {
  (room: Room): (piece: Piece) => Piece;
  (piece: Piece, room: Room): Piece;
} = Function.dual(2, ({ draw, height, width }: Piece, { above = 0, below = 0, beside = 0 }: Room): Piece => {
  return {
    draw: (left, top) => {
      return draw(left + beside, top + above);
    },
    height: above + height + below,
    width: width + 2 * beside,
  };
});

/**
 * Pieces one under another.
 */
export const piled = (pieces: readonly Piece[], gap = 0): Piece => {
  const [end, placed] = Array.mapAccum(pieces, 0, (start, piece) => {
    return [
      start + piece.height + gap,
      {
        piece,
        start,
      },
    ];
  });

  return {
    draw: (left, top) => {
      return pipe(
        placed,
        Array.map(({ piece, start }) => {
          return piece.draw(left, top + start);
        }),
        Array.join(''),
      );
    },
    height: Number.max(0, end - gap),
    width: largestOf(Array.map(pieces, Struct.get('width'))),
  };
};

/**
 * One row, every piece in its middle. A spread one leaves the rest of its width between the pieces.
 */
const row = (pieces: readonly Piece[], { gap, isSpread, width }: Rows): Piece => {
  const height = largestOf(Array.map(pieces, Struct.get('height')));
  const between = isSpread && Predicate.isTupleOfAtLeast(pieces, 2) ? (width - widthsOf(pieces)) / (pieces.length - 1) : gap;

  const [end, placed] = Array.mapAccum(pieces, 0, (start, piece) => {
    return [
      start + piece.width + between,
      {
        piece,
        start,
      },
    ];
  });

  return {
    draw: (left, top) => {
      return pipe(
        placed,
        Array.map(({ piece, start }) => {
          return piece.draw(left + start, top + (height - piece.height) / 2);
        }),
        Array.join(''),
      );
    },
    height,
    width: Number.max(0, end - between),
  };
};

/**
 * The pieces that fit into one row, of which there is at least one, and the others.
 */
const firstRow = (pieces: readonly [Piece, ...Piece[]], { gap, width }: Rows) => {
  const ends = pipe(
    pieces,
    Array.scan(-gap, (end, piece) => {
      return end + gap + piece.width;
    }),
    Array.drop(1),
  );

  const fitting = Array.takeWhile(ends, (end) => {
    return end <= width;
  });

  return Array.splitAt(pieces, Number.max(1, fitting.length));
};

/**
 * Pieces side by side, in as many rows as they need.
 */
export const inRows: {
  (rows: Rows): (pieces: readonly Piece[]) => Piece;
  (pieces: readonly Piece[], rows: Rows): Piece;
} = Function.dual(2, (pieces: readonly Piece[], rows: Rows): Piece => {
  const broken = Array.chop(pieces, (rest) => {
    const [first, others] = firstRow(rest, rows);

    return [row(first, rows), others];
  });

  return piled(broken, rows.rowGap);
});
