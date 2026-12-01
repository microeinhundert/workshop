import { Array, Function, Option, pipe, type Predicate, String } from 'effect';

/**
 * How much prose a page may set in one go: the most words a paragraph has, and the most paragraphs one after another
 * before a code block, a list, a table or a component breaks them up (none for no limit).
 */
export interface ProseLimits {
  readonly paragraphWords: number;
  readonly run: Option.Option<number>;
}

/**
 * The limits of a page on the main path: paragraphs of about three sentences, and no more than three in a row.
 */
export const MAIN_PATH_LIMITS: ProseLimits = {
  paragraphWords: 60,
  run: Option.some(3),
};

/**
 * The limits of a deep dive, which may be long but not dense: one idea per paragraph, about six sentences at most.
 */
export const DEEP_DIVE_LIMITS: ProseLimits = {
  paragraphWords: 120,
  run: Option.none(),
};

/**
 * The most source paths (`src/…`, `tests/…`, `tooling/…`) a deep dive names in its text, outside its tables and its
 * "Where it lives" section: a path stays in a sentence only where it is the point of it.
 */
export const MAX_SOURCE_PATHS = 12;

/**
 * The section of a deep dive that lists its source files.
 */
const WHERE_IT_LIVES = '\n## Where it lives\n';

/**
 * A source path of the kit as a code span names it.
 */
const SOURCE_PATH = /`(?:src|tests|tooling)\/[^`]+`/gu;

/**
 * The front matter line that marks a page as a deep dive, where long explanations belong.
 */
const DEEP_DIVE = /^---\n[\s\S]*?^deepDive: true$[\s\S]*?^---$/mu;

/**
 * The front matter at the top of a page.
 */
const FRONT_MATTER = /^---\n[\s\S]*?\n---\n/u;

/**
 * The summary a deep dive opens with, before its first section.
 */
const SUMMARY = /^\*\*In short[:.]?\*\*/u;

/**
 * A line that opens or closes a fenced code block.
 */
const FENCE = /^\s*(?:`{3,}|~{3,})/u;

/**
 * A line that opens an accordion, whose content is the detail a reader expands on purpose.
 */
const ACCORDION_OPEN = /^\s*<Accordion[\s>]/u;

/**
 * A line that closes an accordion.
 */
const ACCORDION_CLOSE = /<\/Accordion>/u;

/**
 * The first line of a block that breaks prose up: a list item, a table, a component or HTML, or a code block.
 */
const BREAK = /^(?:[-*+] |\d+\. |\||<|`{3,}|~{3,})/u;

/**
 * The first line of a block that neither counts as prose nor breaks it up: a heading, an import or an export.
 */
const NEUTRAL = /^(?:#|import |export )/u;

/**
 * A Markdown link, read as its text.
 */
const LINK = /\[(?<text>[^\]]*)\]\([^)]*\)/gu;

/**
 * Where a page's lines stand while they are read: inside a code block or how many accordions deep, the lines of the
 * block being read, and the blocks read so far.
 */
interface LineScan {
  readonly accordions: number;
  readonly blocks: readonly (readonly string[])[];
  readonly current: readonly string[];
  readonly fenced: boolean;
}

/**
 * The scan before the first line.
 */
const NO_LINES: LineScan = {
  accordions: 0,
  blocks: [],
  current: [],
  fenced: false,
};

/**
 * The scan with the block being read ended, if it has lines, and the given block after it.
 */
const endBlock = (scan: LineScan, ...next: readonly (readonly string[])[]): LineScan => {
  const ended = Array.isReadonlyArrayEmpty(scan.current) ? scan.blocks : [...scan.blocks, scan.current];

  return {
    ...scan,
    blocks: [...ended, ...next],
    current: [],
  };
};

/**
 * The scan one line further inside a code block or an accordion: a code block ends at its closing fence, and the
 * content of an accordion, a code block in it included, is skipped until the accordion closes.
 */
const scanSkipped = (scan: LineScan, line: string): LineScan => {
  if (scan.fenced) {
    return {
      ...scan,
      fenced: !FENCE.test(line),
    };
  }

  const opens = ACCORDION_OPEN.test(line) ? 1 : 0;
  const closes = ACCORDION_CLOSE.test(line) ? 1 : 0;

  return {
    ...scan,
    accordions: scan.accordions + opens - closes,
    fenced: FENCE.test(line),
  };
};

/**
 * The scan one line further. A code block is one block of its own, its fence line kept, whatever blank lines it holds;
 * the content of an accordion is skipped; a blank line ends a block.
 */
const scanLine = (scan: LineScan, line: string): LineScan => {
  if (scan.fenced || scan.accordions > 0) {
    return scanSkipped(scan, line);
  }

  if (ACCORDION_OPEN.test(line) || FENCE.test(line)) {
    return {
      ...endBlock(scan, [line]),
      accordions: ACCORDION_OPEN.test(line) ? 1 : 0,
      fenced: FENCE.test(line),
    };
  }

  if (String.isEmpty(String.trim(line))) {
    return endBlock(scan);
  }

  return {
    ...scan,
    current: [...scan.current, line],
  };
};

/**
 * The blocks of a page below its front matter, as {@link scanLine} reads them.
 */
const pageBlocks = (text: string) => {
  const body = pipe(text, String.replace(FRONT_MATTER, ''));

  return endBlock(Array.reduce(String.split(body, '\n'), NO_LINES, scanLine)).blocks;
};

/**
 * The first line of a block, with its indentation dropped.
 */
const firstLine = (block: readonly string[]) => {
  return pipe(Array.head(block), Option.getOrElse(Function.constant('')), String.trimStart);
};

/**
 * Whether a block is a paragraph of prose.
 */
const isProse: Predicate.Predicate<readonly string[]> = (block) => {
  const first = firstLine(block);

  return !BREAK.test(first) && !NEUTRAL.test(first);
};

/**
 * Whether a block breaks prose up.
 */
const isBreak: Predicate.Predicate<readonly string[]> = (block) => {
  return BREAK.test(firstLine(block));
};

/**
 * The words of a paragraph as a reader counts them: a link by its text.
 */
const wordCount = (lines: readonly string[]) => {
  return pipe(Array.join(lines, ' '), String.replaceAll(LINK, '$<text>'), String.trim, String.split(/\s+/u), Array.length);
};

/**
 * The opening words of a paragraph, to name it in a problem.
 */
const opening = (lines: readonly string[]) => {
  return pipe(Array.join(lines, ' '), String.trim, String.split(/\s+/u), Array.take(8), Array.join(' '));
};

/**
 * How far the prose of a page has run: the paragraphs since the last break, and the problems found so far.
 */
interface ProseRun {
  readonly problems: readonly string[];
  readonly run: number;
}

/**
 * The run before the first block.
 */
const NO_PROSE: ProseRun = {
  problems: [],
  run: 0,
};

/**
 * The problems of one paragraph that makes a run of the given length: too many words, and a run one too long.
 */
const paragraphProblems = (block: readonly string[], run: number, limits: ProseLimits): readonly string[] => {
  const words = wordCount(block);

  const long = Array.filter([`a paragraph of ${words} words (at most ${limits.paragraphWords}): "${opening(block)}…"`], () => {
    return words > limits.paragraphWords;
  });

  const wall = Option.match(limits.run, {
    onNone: Function.constant([]),
    onSome: (most) => {
      return Array.filter([`${run} paragraphs of prose in a row (at most ${most}), up to "${opening(block)}…"`], () => {
        return run === most + 1;
      });
    },
  });

  return [...long, ...wall];
};

/**
 * The run one block further: a break starts it over, a heading leaves it, and a paragraph adds to it and its problems.
 */
const runBlock = (limits: ProseLimits) => {
  return (state: ProseRun, block: readonly string[]): ProseRun => {
    if (isBreak(block)) {
      return {
        problems: state.problems,
        run: 0,
      };
    }

    if (!isProse(block)) {
      return state;
    }

    const run = state.run + 1;

    return {
      problems: [...state.problems, ...paragraphProblems(block, run, limits)],
      run,
    };
  };
};

/**
 * Whether a page is a deep dive: its front matter says `deepDive: true`.
 */
export const isDeepDive = (text: string) => {
  return DEEP_DIVE.test(text);
};

/**
 * What makes a page denser than the given limits allow: each paragraph of more words, and each run of more paragraphs
 * with no code block, list, table or component between them. The content of an accordion is detail the reader opens
 * on purpose, and is not checked.
 */
export const proseProblems = (text: string, limits: ProseLimits): readonly string[] => {
  return Array.reduce(pageBlocks(text), NO_PROSE, runBlock(limits)).problems;
};

/**
 * Whether a deep dive opens with a summary: a paragraph starting `**In short:**` before its first section.
 */
const hasSummary = (text: string) => {
  const intro = Array.takeWhile(pageBlocks(text), (block) => {
    return !pipe(firstLine(block), String.startsWith('## '));
  });

  return Array.some(intro, (block) => {
    return SUMMARY.test(firstLine(block));
  });
};

/**
 * The source paths a deep dive names outside its tables and its "Where it lives" section.
 */
const inlineSourcePaths = (text: string) => {
  const body = pipe(String.split(text, WHERE_IT_LIVES), Array.headNonEmpty);

  return pipe(
    String.split(body, '\n'),
    Array.filter((line) => {
      return !pipe(String.trimStart(line), String.startsWith('|'));
    }),
    Array.flatMap((line) => {
      return pipe(line, String.matchAll(SOURCE_PATH), Array.fromIterable);
    }),
    Array.length,
  );
};

/**
 * What a deep dive's source paths make hard to read: a page that names them without a "Where it lives" section to
 * gather them, or more than {@link MAX_SOURCE_PATHS} of them in its text.
 */
const sourcePathProblems = (text: string): readonly string[] => {
  const inline = inlineSourcePaths(text);
  const gathered = pipe(text, String.includes(WHERE_IT_LIVES));

  const missing = Array.filter(['source paths but no "## Where it lives" section'], () => {
    return inline > 0 && !gathered;
  });

  const many = Array.filter([`${inline} source paths in its text (at most ${MAX_SOURCE_PATHS}); move them to "Where it lives"`], () => {
    return inline > MAX_SOURCE_PATHS;
  });

  return [...missing, ...many];
};

/**
 * What makes a page hard to read where it stands: a page on the main path is held to {@link MAIN_PATH_LIMITS}; a deep
 * dive to {@link DEEP_DIVE_LIMITS}, opens with an `**In short:**` summary, and gathers its source paths under "Where it
 * lives", naming at most {@link MAX_SOURCE_PATHS} in its text.
 */
export const readabilityProblems = (text: string, deepDive: boolean): readonly string[] => {
  if (!deepDive) {
    return proseProblems(text, MAIN_PATH_LIMITS);
  }

  const summary = Array.filter(['no "**In short:**" summary before its first section'], () => {
    return !hasSummary(text);
  });

  return [...summary, ...sourcePathProblems(text), ...proseProblems(text, DEEP_DIVE_LIMITS)];
};
