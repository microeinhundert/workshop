import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { COMPONENT_BLOCKS_CONSTRUCTOR } from '#src/features/docs/lib/component-blocks-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * A list written directly inside a component, which the formatter joins into one line.
 */
const CROWDED = unindent`
  <Callout title="Before you start">
  - First item.
  - Second item.
  </Callout>
`;

/**
 * The same list with a blank line after the opening tag and before the closing tag, which the formatter keeps.
 */
const SPACED = unindent`
  <Callout title="Before you start">

  - First item.
  - Second item.

  </Callout>
`;

layer(NodeServices.layer)('Component blocks', (it) => {
  it.effect('reports block Markdown directly after a component’s opening tag and before its closing tag in an MDX page, and passes a spaced one and other files', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
        },
        'projects/kit/apps/docs/content/docs/crowded.mdx': CROWDED,
        'projects/kit/apps/docs/content/docs/spaced.mdx': SPACED,
        'projects/kit/apps/docs/notes.md': CROWDED,
      });

      const check = yield* builtCheck(COMPONENT_BLOCKS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('component-blocks'),
          fix: 'Leave a blank line after the opening tag and before the closing tag, as the docs shell’s README says under "Block Markdown inside a component".',
          message: 'Line 2 of projects/kit/apps/docs/content/docs/crowded.mdx starts block Markdown directly after the opening tag `<Callout title="Before you start">`, so `vp fmt` joins it into the tag’s line and the page loses the block.',
          subject: 'projects/kit/apps/docs/content/docs/crowded.mdx:2',
        },
        {
          entry: CheckIdSchema.make('component-blocks'),
          fix: 'Leave a blank line after the opening tag and before the closing tag, as the docs shell’s README says under "Block Markdown inside a component".',
          message: 'Line 4 of projects/kit/apps/docs/content/docs/crowded.mdx holds the closing tag `</Callout>` directly after block Markdown, so `vp fmt` can pull the tag into the block.',
          subject: 'projects/kit/apps/docs/content/docs/crowded.mdx:4',
        },
      ]);
    });
  });
});
