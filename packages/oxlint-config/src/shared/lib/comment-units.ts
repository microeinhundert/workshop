import { Array, Function, Match, Option, pipe, String, Tuple } from 'effect';

/**
 * One line of a comment's body: the frame before its text (` * ` of a JSDoc line, `  // ` of a line comment) and the
 * text, which together make the physical line.
 */
export interface CommentLine {
  /**
   * What stands before the text on the physical line.
   */
  readonly frame: string;
  /**
   * What the line says.
   */
  readonly text: string;
}

/**
 * What a line of a comment's body is, which decides whether its paragraph may be filled again: `plain` text, a list
 * `item`, a `tag` line, and the lines that are left as they are (`blank`, `fence` lines and the `code` between them or
 * after `@example`, `indented` text and `other` markup such as tables, headings and aligned columns).
 */
export type LineKind = 'blank' | 'code' | 'fence' | 'indented' | 'item' | 'other' | 'plain' | 'tag';

/**
 * Where a line stands in a comment.
 */
interface Scan {
  /**
   * Whether the line is inside the example of an `@example` tag.
   */
  readonly inExample: boolean;
  /**
   * Whether the line is inside a code fence.
   */
  readonly inFence: boolean;
}

/**
 * A body line with its kind and its index in the body.
 */
export interface KindedLine {
  /**
   * The position of the line in the body.
   */
  readonly index: number;
  /**
   * What the line is.
   */
  readonly kind: LineKind;
  /**
   * The line itself.
   */
  readonly line: CommentLine;
}

/**
 * A paragraph of a comment: its first line and the lines that continue it, such as the lines of one list item, or of
 * one paragraph or tag.
 */
export interface Unit {
  /**
   * How many spaces the continuation lines are indented by.
   */
  readonly hanging: number;
  /**
   * What the first line is, and so what the unit is.
   */
  readonly kind: LineKind;
  /**
   * The lines of the unit, the first one first.
   */
  readonly lines: readonly KindedLine[];
}

/**
 * The marker of a list item with the spaces after it (`- `, `1. `).
 */
const ITEM_MARKER = /^(?:[-*+]|\d+[.)]) +/u;

/**
 * Text that aligns columns or draws with runs of spaces, which a fill would ruin.
 */
const ALIGNED = /\S {2,}\S/u;

/**
 * Text that opens a table, a heading, markup or a quotation, which a fill would ruin.
 */
const MARKUP = /^[|#<>]/u;

/**
 * The words of a text: runs of characters without a space, where a backtick span and an inline tag (`{@link a b}`)
 * count as one word.
 */
const WORD = /(?:`[^`]*`|\{@[^}]*\}|[^\s`{]|[`{])+/gu;

/**
 * A word that opens a line of another kind where it comes first: the marker of a list item, markup, a tag or a fence.
 */
const OPENER = /^(?:(?:[-*+]|\d+[.)])$|[|#<>@]|```)/u;

/**
 * The words of a text as a fill may set them: a word that would open a line of another kind stays on the line of the
 * word before it.
 */
export const fillWords = (words: readonly string[]): readonly string[] => {
  return Array.reduce(words, Array.empty<string>(), (placed, word) => {
    if (!OPENER.test(word) || !Array.isReadonlyArrayNonEmpty(placed)) {
      return Array.append(placed, word);
    }

    return Array.append(Array.initNonEmpty(placed), `${Array.lastNonEmpty(placed)} ${word}`);
  });
};

/**
 * The words of a text.
 */
export const wordsOf = (text: string): readonly string[] => {
  return pipe(
    String.matchAll(text, WORD),
    Array.fromIterable,
    Array.map((found) => {
      return found[0];
    }),
  );
};

/**
 * The kind of a line outside a fence and an example.
 */
const textKind = (text: string): LineKind => {
  if (MARKUP.test(text) || ALIGNED.test(text)) {
    return 'other';
  }

  if (ITEM_MARKER.test(text)) {
    return 'item';
  }

  if (String.startsWith(text, ' ')) {
    return 'indented';
  }

  return 'plain';
};

/**
 * The kind of a line, from where it stands in the comment.
 */
const kindOf = (scan: Scan, text: string): LineKind => {
  const rules: readonly (readonly [boolean, LineKind])[] = [
    [String.isEmpty(String.trim(text)), 'blank'],
    [String.startsWith(text, '```'), 'fence'],
    [scan.inFence, 'code'],
    [String.startsWith(text, '@'), 'tag'],
    [scan.inExample, 'code'],
  ];

  return Option.match(
    Array.findFirst(rules, ([applies]) => {
      return applies;
    }),
    {
      onNone: () => {
        return textKind(text);
      },
      onSome: Tuple.get(1),
    },
  );
};

/**
 * The scan after a line: a fence opens or closes, and a tag opens an example or ends one.
 */
const scanAfter = (scan: Scan, kind: LineKind, text: string): Scan => {
  return Match.value(kind).pipe(
    Match.when('fence', () => {
      return {
        inExample: scan.inExample,
        inFence: !scan.inFence,
      };
    }),
    Match.when('tag', () => {
      return {
        inExample: String.startsWith(text, '@example'),
        inFence: scan.inFence,
      };
    }),
    Match.orElse(Function.constant(scan)),
  );
};

/**
 * The kind of a line, with the scan after it.
 */
const classify = (scan: Scan, { text }: CommentLine): readonly [Scan, LineKind] => {
  const kind = kindOf(scan, text);

  return Tuple.make(scanAfter(scan, kind, text), kind);
};

/**
 * How many spaces a text opens with.
 */
const indentOf = (text: string): number => {
  return String.length(text) - pipe(text, String.trimStart, String.length);
};

/**
 * The marker a list item opens with, with the spaces after it; empty for any other line.
 */
export const markerOf = (text: string): string => {
  return Option.match(String.match(text, ITEM_MARKER), {
    onNone: Function.constant(''),
    onSome: (found) => {
      return found[0];
    },
  });
};

/**
 * The first line of a unit, which tells what the unit is and which lines continue it.
 */
interface Head {
  /**
   * How many spaces the continuation lines are indented by.
   */
  readonly hanging: number;
  /**
   * The position of the first line in the body.
   */
  readonly index: number;
  /**
   * What the first line is.
   */
  readonly kind: LineKind;
}

/**
 * The unit a line opens.
 */
const headOf = ({ index, kind, line }: KindedLine): Head => {
  return {
    hanging: String.length(markerOf(line.text)),
    index,
    kind,
  };
};

/**
 * Whether a line continues the unit that a head opens: plain text after plain text or a tag, or text indented under the
 * marker of a list item.
 */
const continues = (head: Head, { kind, line }: KindedLine): boolean => {
  return Match.value(kind).pipe(
    Match.when('plain', () => {
      return head.kind === 'plain' || head.kind === 'tag';
    }),
    Match.when('indented', () => {
      return head.kind === 'item' && indentOf(line.text) === head.hanging;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * A body's lines with their kinds and indexes.
 */
const kindedLines = (lines: readonly CommentLine[]): readonly KindedLine[] => {
  const [, kinds] = Array.mapAccum(
    lines,
    {
      inExample: false,
      inFence: false,
    },
    classify,
  );

  return Array.map(Array.zip(lines, kinds), ([line, kind], index) => {
    return {
      index,
      kind,
      line,
    };
  });
};

/**
 * The lines of a body with the head of the unit each belongs to.
 */
const headed = (lines: readonly CommentLine[]): readonly (readonly [Head, KindedLine])[] => {
  const [, pairs] = Array.mapAccum(kindedLines(lines), Option.none<Head>(), (previous, kinded) => {
    const head = pipe(
      previous,
      Option.filter((candidate) => {
        return continues(candidate, kinded);
      }),
      Option.getOrElse(() => {
        return headOf(kinded);
      }),
    );

    return Tuple.make(Option.some(head), Tuple.make(head, kinded));
  });

  return pairs;
};

/**
 * The units of a body: each line starts one, or continues the one before it.
 */
export const unitsOf = (lines: readonly CommentLine[]): readonly Unit[] => {
  const pairs = headed(lines);

  if (!Array.isReadonlyArrayNonEmpty(pairs)) {
    return [];
  }

  return Array.map(
    Array.groupWith(pairs, ([first], [second]) => {
      return first.index === second.index;
    }),
    (group) => {
      const [head] = Array.headNonEmpty(group);

      return {
        hanging: head.hanging,
        kind: head.kind,
        lines: Array.map(group, Tuple.get(1)),
      };
    },
  );
};
