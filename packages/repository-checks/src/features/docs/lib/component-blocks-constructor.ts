import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, pipe, String } from 'effect';

import { type CrowdedBlock, crowdedComponentBlocks } from '#src/features/docs/lib/component-blocks.ts';

/**
 * How to fix a crowded block: the blank lines the formatter keeps it by.
 */
const FIX = 'Leave a blank line after the opening tag and before the closing tag, as the docs shell’s README says under "Block Markdown inside a component".';

/**
 * What a crowded block's line holds and what `vp fmt` does to it.
 */
const crowdedMessage = (path: string, { edge, line, tag }: CrowdedBlock): string => {
  if (edge !== 'closing') {
    return `Line ${line} of ${path} starts block Markdown directly after the opening tag \`${tag}\`, so \`vp fmt\` joins it into the tag’s line and the page loses the block.`;
  }

  return `Line ${line} of ${path} holds the closing tag \`${tag}\` directly after block Markdown, so \`vp fmt\` can pull the tag into the block.`;
};

/**
 * Builds the `component-blocks` Check: no MDX page starts block Markdown (a list item, a heading, a block quote, a code
 * fence or a table row) on the line directly after the opening tag of a component or a lowercase HTML element, or ends
 * one directly before its closing tag, since `vp fmt` (oxfmt) joins such a block into the tag's line, or a closing tag
 * into a list, without a failing gate. It reports each such line, by the page's path and the line number.
 */
export const COMPONENT_BLOCKS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const pages = Array.filter(context.files, ({ path }) => {
          return pipe(path, String.endsWith('.mdx'));
        });

        return Effect.succeed(
          Array.flatMap(pages, ({ path, text }) => {
            return Array.map(crowdedComponentBlocks(text), (crowded) => {
              return {
                fix: FIX,
                message: crowdedMessage(path, crowded),
                subject: `${path}:${crowded.line}`,
              };
            });
          }),
        );
      },
    };
  },
  name: 'component-blocks',
  options: NoOptionsSchema,
});
