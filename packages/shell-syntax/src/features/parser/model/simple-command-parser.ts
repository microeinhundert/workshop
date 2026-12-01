import { Array, Function, Match, Option, pipe, Predicate, Schema, String } from 'effect';

import { type Parser, peek, reportFailure, spanSince, take } from '#src/features/parser/model/parser.ts';
import { parseRedirection } from '#src/features/parser/model/redirection-parser.ts';
import { Span } from '#src/features/syntax/model/span.ts';
import { AnyRedirection, Assignment, SimpleCommand, Word } from '#src/features/syntax/model/syntax-tree.ts';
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
 * An element of a simple command.
 */
type Element = AnyRedirection | Assignment | Word;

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
 * The closing `]` of the subscript a word opens in its first literal before `from`, read over its literal parts (a
 * quoted or expanded part is inside the subscript); none when it never closes.
 */
const subscriptClose = (word: Word, from: number) => {
  const start: SubscriptScan = {
    close: Option.none(),
    depth: 1,
  };

  const scanned = pipe(
    word.parts,
    Array.reduce(start, (state, part, index): SubscriptScan => {
      if (Option.isSome(state.close) || !Schema.is(Literal)(part)) {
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

  return scanned.close;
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
const assignmentOf = (word: Word) => {
  return pipe(
    Array.head(word.parts),
    Option.filter(Schema.is(Literal)),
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

/**
 * The next element of a simple command: a redirection, an assignment before the first word, or a word.
 */
const nextElement = (parser: Parser, afterWord: boolean): Option.Option<Element> => {
  return Option.orElse(parseRedirection(parser), () => {
    const token = peek(parser);

    if (!Predicate.isTagged(token, 'Word')) {
      return Option.none();
    }

    take(parser);

    if (afterWord) {
      return Option.some(token.word);
    }

    return Option.orElse(assignmentOf(token.word), () => {
      return Option.some(token.word);
    });
  });
};

/**
 * A simple command: its assignments, words and redirections in any order up to the next operator.
 */
export const parseSimpleCommand = (parser: Parser) => {
  const start = peek(parser).span.start;

  const elements = Array.unfold(false, (afterWord) => {
    return Option.map(nextElement(parser, afterWord), (element): readonly [Element, boolean] => {
      return [element, afterWord || Predicate.isTagged(element, 'Word')];
    });
  });

  if (Array.isReadonlyArrayEmpty(elements)) {
    reportFailure(parser, 'Expected a command.', peek(parser).span);
  }

  return SimpleCommand.make({
    assignments: Array.filter(elements, Schema.is(Assignment)),
    redirections: Array.filter(elements, Schema.is(AnyRedirection)),
    span: spanSince(parser, start),
    words: Array.filter(elements, Schema.is(Word)),
  });
};
