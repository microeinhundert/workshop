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
 * Where the lines of a page stand while they are read: the block being read, and whether the line before lies in a code
 * block.
 */
interface BlockScan {
  readonly block: number;
  readonly inCode: boolean;
}

/**
 * A line that joins a block, as the number of that block in the page and the line.
 */
interface BlockLine {
  readonly block: number;
  readonly line: string;
}

/**
 * Whether two lines belong to the same block.
 */
const isSameBlock = (self: BlockLine, that: BlockLine): boolean => {
  return self.block === that.block;
};

/**
 * The scan before the first line.
 */
const NO_BLOCKS: BlockScan = {
  block: 0,
  inCode: false,
};

/**
 * The scan one line further, with the line when it joins a block: a blank line outside a code block ends the block
 * being read and joins none, any other line joins it, and a fence line opens or closes a code block.
 */
const scanLine = (scan: BlockScan, line: string): readonly [BlockScan, readonly BlockLine[]] => {
  if (!scan.inCode && String.isEmpty(String.trim(line))) {
    return [
      {
        block: scan.block + 1,
        inCode: false,
      },
      [],
    ];
  }

  return [
    {
      block: scan.block,
      inCode: FENCE_LINE.test(line) ? !scan.inCode : scan.inCode,
    },
    [
      {
        block: scan.block,
        line,
      },
    ],
  ];
};

/**
 * The blocks of a page's source, below its front matter, that the Markdown fumadocs-mdx keeps as written: its
 * headings, paragraphs, lists, tables and code blocks, separated by blank lines outside code blocks.
 */
const keptBlocks = (source: string) => {
  const lines = pipe(source, String.replace(FRONT_MATTER, ''), String.split('\n'));
  const [, scanned] = Array.mapAccum(lines, NO_BLOCKS, scanLine);

  const blocks = pipe(
    Array.flatten(scanned),
    Array.match({
      onEmpty: Array.empty<Array.NonEmptyArray<BlockLine>>,
      onNonEmpty: Array.groupWith(isSameBlock),
    }),
    Array.map((block) => {
      return Array.join(
        Array.map(block, ({ line }) => {
          return line;
        }),
        '\n',
      );
    }),
  );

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
