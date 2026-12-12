import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, pipe, String } from 'effect';

import { crowdedComponentBlocks } from '#src/features/docs/lib/component-blocks.ts';

/**
 * How to fix a crowded block: the blank lines the formatter keeps it by.
 */
const FIX = 'Leave a blank line after the opening tag and before the closing tag, as the docs shell’s README says under "Block Markdown inside a component".';

/**
 * Builds the `component-blocks` Check: no MDX page git tracks starts block Markdown (a list item, a heading, a block
 * quote, a code fence or a table row) on the line directly after a component's opening tag, since `vp fmt` (oxfmt)
 * joins such a block into the tag's line and the page loses it without a failing gate. It reports each such line, by
 * the page's path and the line number.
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
            return Array.map(crowdedComponentBlocks(text), ({ line, tag }) => {
              return {
                fix: FIX,
                message: `Line ${line} of ${path} starts block Markdown directly after the opening tag \`${tag}\`, so \`vp fmt\` joins it into the tag’s line and the page loses the block.`,
                subject: `${path}:${line}`,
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
