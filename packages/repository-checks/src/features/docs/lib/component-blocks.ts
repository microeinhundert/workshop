import { Array, Option, pipe, String } from 'effect';

/**
 * The start of an opening tag and its name: `<` and the name of a component (`<Callout`, `<Tabs.Tab`) or of a lowercase
 * HTML element (`<details`), whose block Markdown oxfmt joins as well.
 */
const OPENING_TAG = /^<([A-Za-z][\w.-]*)/u;

/**
 * A closing tag alone on its line (`</Callout>`, `</details>`).
 */
const CLOSING_TAG = /^<\/[A-Za-z][\w.-]*\s*>$/u;

/**
 * The HTML elements that hold nothing, so their tag opens no block: a list after `<hr>` stands on its own.
 */
const VOID_ELEMENTS: readonly string[] = ['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'];

/**
 * The start of a line of block Markdown: a list item, a heading, a block quote, a code fence or a table row.
 */
const BLOCK_START = /^(?:[-*+]\s|\d+[.)]\s|#{1,6}\s|>|```|~~~|\|)/u;

/**
 * The start of a code fence, which opens or closes a code block.
 */
const FENCE = /^(?:```|~~~)/u;

/**
 * The space before the `>` that ends an opening tag written over several lines.
 */
const SPACE_BEFORE_END = /\s+>$/u;

/**
 * A line where block Markdown touches a component's tag, which `vp fmt` can join into one line: block Markdown directly
 * after an opening tag (`opening`, by the block's line) or a closing tag directly after block Markdown (`closing`, by
 * the closing tag's line). Its line number counts from 1, and its tag is on one line.
 */
export interface CrowdedBlock {
  readonly edge: 'closing' | 'opening';
  readonly line: number;
  readonly tag: string;
}

/**
 * Where the reading of a page stands after a line: whether the line ended block Markdown (outside code, or a code
 * block's closing fence), inside a code block or not, the lines of an opening tag not yet ended, the opening tag that
 * ended on the line, and what was found so far.
 */
interface Reading {
  readonly afterBlock: boolean;
  readonly found: readonly CrowdedBlock[];
  readonly inFence: boolean;
  readonly openTag: Option.Option<string>;
  readonly pendingTag: Option.Option<readonly [string, ...string[]]>;
}

/**
 * The reading before the first line.
 */
const START: Reading = {
  afterBlock: false,
  found: [],
  inFence: false,
  openTag: Option.none(),
  pendingTag: Option.none(),
};

/**
 * Whether a trimmed line starts block Markdown.
 */
const isBlock = (trimmed: string): boolean => {
  return pipe(trimmed, String.match(BLOCK_START), Option.isSome);
};

/**
 * What an opening tag's line, or its last line, leaves open: the tag, unless it closes itself (`<HookFlow />`); a tag
 * closed on its own line (`<Callout>One line.</Callout>`) still leaves it open, since oxfmt joins block Markdown after
 * the whole element; a line that does not end the tag leaves its lines pending.
 */
const afterTagLine = (reading: Reading, lines: readonly [string, ...string[]]): Reading => {
  const last = Array.lastNonEmpty(lines);

  if (!pipe(last, String.endsWith('>'))) {
    return {
      ...reading,
      pendingTag: Option.some(lines),
    };
  }

  const tag = pipe(Array.join(lines, ' '), String.replace(SPACE_BEFORE_END, '>'));

  if (pipe(tag, String.endsWith('/>'))) {
    return reading;
  }

  return {
    ...reading,
    openTag: Option.some(tag),
  };
};

/**
 * What was found once a line is read: a line of block Markdown directly after an opening tag, and a closing tag
 * directly after a line of block Markdown, are added to it.
 */
const foundAtTags = (reading: Reading, trimmed: string, line: number): readonly CrowdedBlock[] => {
  const afterOpening = Option.match(reading.openTag, {
    onNone: () => {
      return reading.found;
    },
    onSome: (tag) => {
      if (!isBlock(trimmed)) {
        return reading.found;
      }

      const crowded: CrowdedBlock = {
        edge: 'opening',
        line,
        tag,
      };

      return Array.append(reading.found, crowded);
    },
  });

  if (!reading.afterBlock || !pipe(trimmed, String.match(CLOSING_TAG), Option.isSome)) {
    return afterOpening;
  }

  const crowded: CrowdedBlock = {
    edge: 'closing',
    line,
    tag: trimmed,
  };

  return Array.append(afterOpening, crowded);
};

/**
 * Whether a trimmed line starts an opening tag that can hold block Markdown: a component's, or a lowercase HTML
 * element's other than a void element's.
 */
const opensTag = (trimmed: string): boolean => {
  return pipe(
    trimmed,
    String.match(OPENING_TAG),
    Option.exists((match) => {
      return !Array.contains(VOID_ELEMENTS, match[1] ?? '');
    }),
  );
};

/**
 * Reads the tag a line goes on (the lines of an opening tag still pending) or starts (an opening tag).
 */
const readTag = (next: Reading, pendingTag: Option.Option<readonly [string, ...string[]]>, trimmed: string): Reading => {
  if (Option.isSome(pendingTag)) {
    return afterTagLine(next, Array.append(pendingTag.value, trimmed));
  }

  if (opensTag(trimmed)) {
    return afterTagLine(next, [trimmed]);
  }

  return next;
};

/**
 * Reads one line of a page, numbered from 1.
 */
const readLine = (reading: Reading, text: string, line: number): Reading => {
  const trimmed = String.trim(text);
  const fence = pipe(trimmed, String.match(FENCE), Option.isSome);

  if (reading.inFence) {
    return {
      ...reading,
      afterBlock: fence,
      inFence: !fence,
    };
  }

  const found = foundAtTags(reading, trimmed, line);

  const next: Reading = {
    afterBlock: isBlock(trimmed),
    found,
    inFence: fence,
    openTag: Option.none(),
    pendingTag: Option.none(),
  };

  return readTag(next, reading.pendingTag, trimmed);
};

/**
 * The lines of an MDX page, outside code blocks, where block Markdown (a list item, a heading, a block quote, a code
 * fence or a table row) touches the tag of a component or of a lowercase HTML element: the block's first line directly
 * after the opening tag, and the closing tag directly after the block's last line. oxfmt joins a block after an opening
 * tag into the tag's line, so the page loses it, and pulls a closing tag after a list into its last item; a blank line
 * after the opening tag and before the closing tag keeps both apart.
 */
export const crowdedComponentBlocks = (page: string): readonly CrowdedBlock[] => {
  const lines = String.split(page, '\n');

  return Array.reduce(lines, START, (reading, text, index) => {
    return readLine(reading, text, index + 1);
  }).found;
};
