import { Array, Function, Match, Option, pipe, Schema, String } from 'effect';

import { Span } from '#src/features/syntax/model/span.ts';
import { Assignment, Word } from '#src/features/syntax/model/syntax-tree.ts';
import { Literal } from '#src/features/syntax/model/word-parts.ts';

/**
 * The start of an assignment word: a name, then `=` or `+=`.
 */
const ASSIGNMENT = /^([A-Za-z_]\w*)(\+?)=/u;

/**
 * The start of an element assignment word: a name, then the `[` of its subscript.
 */
const ELEMENT_START = /^([A-Za-z_]\w*)\[/u;

/**
 * The operator after an element assignment's subscript: `=` or `+=`.
 */
const ELEMENT_OPERATOR = /^\+?=/u;

/**
 * Whether a part of a word is literal text.
 */
const isLiteral = Schema.is(Literal);

/**
 * The part of a literal from `start` to `end`, none when it is empty.
 */
const literalSlice = (literal: Literal, start: number, end: number) => {
  const text = pipe(literal.text, String.slice(start, end));

  if (String.isEmpty(text)) {
    return [];
  }

  return [
    Literal.make({
      span: Span.make({
        end: end >= literal.text.length ? literal.span.end : literal.span.start + end,
        start: literal.span.start + start,
      }),
      text,
    }),
  ];
};

/**
 * A position in a word: a literal part, its index among the word's parts and an offset in its text.
 */
interface WordPosition {
  readonly at: number;
  readonly index: number;
  readonly literal: Literal;
}

/**
 * Where a subscript runs in a word: from just past its `[` to its closing `]`.
 */
interface SubscriptBounds {
  readonly close: WordPosition;
  readonly open: WordPosition;
}

/**
 * The value of an assignment: the rest of a literal from the position just past its `=`, and the parts after it.
 */
const assignedValue = (word: Word, { at, index, literal }: WordPosition) => {
  return Word.make({
    parts: [...literalSlice(literal, at, literal.text.length), ...Array.drop(word.parts, index + 1)],
    span: Span.make({
      end: word.span.end,
      start: literal.span.start + at,
    }),
  });
};

/**
 * How far a scan for a subscript's closing `]` got: how deep in brackets it is, and the offset of the `]` once found.
 */
interface BracketScan {
  readonly closed: Option.Option<number>;
  readonly depth: number;
}

/**
 * How far a scan of a word's parts for a subscript's closing `]` got: how deep in brackets it is, and where the `]`
 * stands once found.
 */
interface SubscriptScan {
  readonly close: Option.Option<WordPosition>;
  readonly depth: number;
}

/**
 * The scan after one character: a `[` opens a bracket, a `]` closes one, the outermost one at its offset.
 */
const scannedCharacter = (scan: BracketScan, char: string, index: number): BracketScan => {
  return Match.value(char).pipe(
    Match.when('[', () => {
      return {
        ...scan,
        depth: scan.depth + 1,
      };
    }),
    Match.when(']', () => {
      return {
        closed: scan.depth === 1 ? Option.some(index) : Option.none(),
        depth: scan.depth - 1,
      };
    }),
    Match.orElse(Function.constant(scan)),
  );
};

/**
 * Scans a literal's text from `from` at a bracket depth for the `]` that closes the outermost `[`, nested brackets
 * (`a[b[1]]`) counted.
 */
const scanBrackets = (text: string, from: number, depth: number): BracketScan => {
  const start: BracketScan = {
    closed: Option.none(),
    depth,
  };

  return pipe(
    text,
    String.split(''),
    Array.reduce(start, (scan, char, index) => {
      if (index < from || Option.isSome(scan.closed)) {
        return scan;
      }

      return scannedCharacter(scan, char, index);
    }),
  );
};

/**
 * The scan of a word's literal parts (a quoted or expanded part is inside the subscript) for the closing `]` of the
 * subscript it opens in its first literal before `from`: the `]` once found, and how deep in brackets the word ends.
 */
const scanSubscript = (word: Word, from: number) => {
  const start: SubscriptScan = {
    close: Option.none(),
    depth: 1,
  };

  return pipe(
    word.parts,
    Array.reduce(start, (state, part, index): SubscriptScan => {
      if (Option.isSome(state.close) || !isLiteral(part)) {
        return state;
      }

      const scan = scanBrackets(part.text, index === 0 ? from : 0, state.depth);

      return {
        close: Option.map(scan.closed, (at) => {
          return {
            at,
            index,
            literal: part,
          };
        }),
        depth: scan.depth,
      };
    }),
  );
};

/**
 * The closing `]` of the subscript a word opens in its first literal before `from`, read over its literal parts; none
 * when it never closes.
 */
const subscriptClose = (word: Word, from: number) => {
  return scanSubscript(word, from).close;
};

/**
 * How many brackets deep a word that opens an element's subscript (`a[i`) ends, when the subscript is still open at
 * its end; none for any other word.
 */
export const openSubscriptDepth = (word: Word) => {
  return pipe(
    Array.head(word.parts),
    Option.filter(isLiteral),
    Option.flatMap((first) => {
      return pipe(first.text, String.match(ELEMENT_START));
    }),
    Option.map((match) => {
      return scanSubscript(word, match[0].length);
    }),
    Option.filter((scan) => {
      return Option.isNone(scan.close);
    }),
    Option.map((scan) => {
      return scan.depth;
    }),
  );
};

/**
 * The subscript of an element assignment as a word: the parts between its opening position, just past the `[` in its
 * first literal, and its closing `]`.
 */
const subscriptWord = (word: Word, { close, open }: SubscriptBounds) => {
  const parts =
    close.index === open.index
      ? literalSlice(open.literal, open.at, close.at)
      : [...literalSlice(open.literal, open.at, open.literal.text.length), ...pipe(word.parts, Array.take(close.index), Array.drop(open.index + 1)), ...literalSlice(close.literal, 0, close.at)];

  return Word.make({
    parts,
    span: Span.make({
      end: close.literal.span.start + close.at,
      start: open.literal.span.start + open.at,
    }),
  });
};

/**
 * The element assignment of a word whose subscript runs between the given bounds, when `=` or `+=` follows it.
 */
const elementAssignment = (word: Word, name: string, { close, open }: SubscriptBounds) => {
  return pipe(
    close.literal.text,
    String.slice(close.at + 1),
    String.match(ELEMENT_OPERATOR),
    Option.map((operator) => {
      return Assignment.make({
        append: operator[0] === '+=',
        name,
        span: word.span,
        subscript: Option.some(
          subscriptWord(word, {
            close,
            open,
          }),
        ),
        value: assignedValue(word, {
          ...close,
          at: close.at + 1 + operator[0].length,
        }),
      });
    }),
  );
};

/**
 * The element assignment a word is (`a[0]=x`, `a[$i]+=y`, `m["k k"]=v`), or nothing when its subscript never closes or
 * no `=` follows it.
 */
const elementAssignmentOf = (word: Word, first: Literal) => {
  return pipe(
    first.text,
    String.match(ELEMENT_START),
    Option.flatMap((match) => {
      const open: WordPosition = {
        at: match[0].length,
        index: 0,
        literal: first,
      };

      return Option.flatMap(subscriptClose(word, open.at), (close) => {
        return elementAssignment(word, match[1] ?? '', {
          close,
          open,
        });
      });
    }),
  );
};

/**
 * The assignment a word is (`NAME=value`, `NAME+=value`, an element's `NAME[subscript]=value`), or nothing when it is
 * a plain word.
 */
export const assignmentOf = (word: Word) => {
  return pipe(
    Array.head(word.parts),
    Option.filter(isLiteral),
    Option.flatMap((first) => {
      const plain = pipe(
        first.text,
        String.match(ASSIGNMENT),
        Option.map((match) => {
          return Assignment.make({
            append: match[2] === '+',
            name: match[1] ?? '',
            span: word.span,
            subscript: Option.none(),
            value: assignedValue(word, {
              at: match[0].length,
              index: 0,
              literal: first,
            }),
          });
        }),
      );

      return Option.orElse(plain, () => {
        return elementAssignmentOf(word, first);
      });
    }),
  );
};
