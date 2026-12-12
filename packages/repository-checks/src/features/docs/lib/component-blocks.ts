import { Array, Option, pipe, String } from 'effect';

/**
 * The start of a component's opening tag: `<` and a capitalised name (`<Callout`, `<Tabs.Tab`). A lowercase name is an
 * HTML element, which is not a component.
 */
const COMPONENT_TAG = /^<[A-Z][\w.]*/u;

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
 * A line of block Markdown written directly after a component's opening tag, which `vp fmt` joins into the tag's line:
 * its line number, from 1, and the opening tag it follows, on one line.
 */
export interface CrowdedBlock {
  readonly line: number;
  readonly tag: string;
}

/**
 * Where the reading of a page stands after a line: inside a code block or not, the lines of an opening tag not yet
 * ended, the opening tag that ended on the line, and what was found so far.
 */
interface Reading {
  readonly found: readonly CrowdedBlock[];
  readonly inFence: boolean;
  readonly openTag: Option.Option<string>;
  readonly pendingTag: Option.Option<readonly [string, ...string[]]>;
}

/**
 * The reading before the first line.
 */
const START: Reading = {
  found: [],
  inFence: false,
  openTag: Option.none(),
  pendingTag: Option.none(),
};

/**
 * What an opening tag's line, or its last line, leaves open: the tag, unless it closes itself (`<HookFlow />`) or
 * closes on the same line (`<Callout>One line.</Callout>`); a line that does not end the tag leaves its lines pending.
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

  if (pipe(tag, String.endsWith('/>')) || pipe(tag, String.includes('</'))) {
    return reading;
  }

  return {
    ...reading,
    openTag: Option.some(tag),
  };
};

/**
 * What was found once a line is read: a line of block Markdown directly after an opening tag is added to it.
 */
const foundAfterTag = (reading: Reading, trimmed: string, line: number): readonly CrowdedBlock[] => {
  return Option.match(reading.openTag, {
    onNone: () => {
      return reading.found;
    },
    onSome: (tag) => {
      if (!pipe(trimmed, String.match(BLOCK_START), Option.isSome)) {
        return reading.found;
      }

      return Array.append(reading.found, {
        line,
        tag,
      });
    },
  });
};

/**
 * Reads the tag a line goes on (the lines of an opening tag still pending) or starts (a component's opening tag).
 */
const readTag = (next: Reading, pendingTag: Option.Option<readonly [string, ...string[]]>, trimmed: string): Reading => {
  if (Option.isSome(pendingTag)) {
    return afterTagLine(next, Array.append(pendingTag.value, trimmed));
  }

  if (pipe(trimmed, String.match(COMPONENT_TAG), Option.isSome)) {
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
      inFence: !fence,
    };
  }

  const found = foundAfterTag(reading, trimmed, line);

  const next: Reading = {
    found,
    inFence: fence,
    openTag: Option.none(),
    pendingTag: Option.none(),
  };

  return readTag(next, reading.pendingTag, trimmed);
};

/**
 * The lines of an MDX page that start block Markdown (a list item, a heading, a block quote, a code fence or a table
 * row) directly after a component's opening tag, outside code blocks. oxfmt joins such a block into the tag's line, so
 * the page loses it; a blank line after the opening tag (and before the closing tag) keeps it.
 */
export const crowdedComponentBlocks = (page: string): readonly CrowdedBlock[] => {
  const lines = String.split(page, '\n');

  return Array.reduce(lines, START, (reading, text, index) => {
    return readLine(reading, text, index + 1);
  }).found;
};
