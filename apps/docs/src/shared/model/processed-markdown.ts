import { Array, pipe, String } from 'effect';

/**
 * A page's front matter, at the start of its source.
 */
const FRONT_MATTER = /^---\n[\s\S]*?\n---\n/u;

/**
 * A line that opens or closes a fenced code block.
 */
const FENCE_LINE = /^\s*(?:`{3,}|~{3,})/u;

/**
 * The id fumadocs writes after a heading of the Markdown it keeps (`## Presets [#presets]`).
 */
const HEADING_ID = /^(?<heading>#{1,6} .*?) \[#[^\]\n]+\]$/gmu;

/**
 * An embed of fumadocs as written, which the Markdown it keeps writes out.
 */
const INCLUDE = /<include[^>]*>[^<]*<\/include>/gu;

/**
 * How a block of the source starts when the Markdown does not keep it as written: a component or an embed, which the
 * Markdown writes out or reformats, an image, whose file the build bundles under a URL of its own, and the module's
 * imports and exports.
 */
const REWRITTEN_STARTS = ['<', '![', 'import ', 'export '];

/**
 * The blocks of a page's source read so far, the lines of the one being read, and whether those lie in a code block.
 */
interface BlockScan {
  readonly blocks: readonly string[];
  readonly current: readonly string[];
  readonly inCode: boolean;
}

/**
 * The scan before the first line.
 */
const NO_BLOCKS: BlockScan = {
  blocks: [],
  current: [],
  inCode: false,
};

/**
 * The blocks read so far with the one being read closed, unless it is empty.
 */
const closed = ({ blocks, current }: BlockScan): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(current)) {
    return blocks;
  }

  return [...blocks, Array.join(current, '\n')];
};

/**
 * The scan one line further: a blank line outside a code block closes the block being read, any other line joins it,
 * and a fence line opens or closes a code block.
 */
const scanLine = (scan: BlockScan, line: string): BlockScan => {
  if (!scan.inCode && String.isEmpty(String.trim(line))) {
    return {
      blocks: closed(scan),
      current: [],
      inCode: false,
    };
  }

  return {
    blocks: scan.blocks,
    current: [...scan.current, line],
    inCode: FENCE_LINE.test(line) ? !scan.inCode : scan.inCode,
  };
};

/**
 * The blocks of a page's source, below its front matter, that the Markdown fumadocs-mdx keeps as written: its
 * headings, paragraphs, lists, tables and code blocks, separated by blank lines outside code blocks.
 */
const keptBlocks = (source: string) => {
  const lines = pipe(source, String.replace(FRONT_MATTER, ''), String.split('\n'));
  const blocks = closed(Array.reduce(lines, NO_BLOCKS, scanLine));

  return Array.filter(blocks, (block) => {
    return !Array.some(REWRITTEN_STARTS, (start) => {
      return pipe(block, String.startsWith(start));
    });
  });
};

/**
 * What the Markdown fumadocs-mdx keeps of a page lost of its source: each heading, paragraph, list, table or code block
 * of the source it does not hold as written (its headings read without the ids fumadocs adds), then each embed it left
 * unexpanded. fumadocs knows what to write for a node of the page by the node itself, so a remark plugin that copies a
 * node, rather than changing it in place, splices the page's text at the wrong places without any error.
 */
export const markdownLosses = (source: string, processed: string): readonly string[] => {
  const kept = pipe(processed, String.replaceAll(HEADING_ID, '$<heading>'));

  const lost = Array.filter(keptBlocks(source), (block) => {
    return !pipe(kept, String.includes(block));
  });

  const unexpanded = pipe(
    processed,
    String.matchAll(INCLUDE),
    Array.fromIterable,
    Array.map((match) => {
      return match[0];
    }),
  );

  return [...lost, ...unexpanded];
};
