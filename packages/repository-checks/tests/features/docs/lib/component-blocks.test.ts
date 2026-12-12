import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { crowdedComponentBlocks } from '#src/features/docs/lib/component-blocks.ts';

describe('Component blocks', () => {
  it('reports a list line directly after a component’s opening tag', () => {
    const page = unindent`
      # Setup

      <Callout title="Before you start">
      - First item.
      - Second item.
      </Callout>
    `;

    assert.deepStrictEqual(crowdedComponentBlocks(page), [
      {
        line: 4,
        tag: '<Callout title="Before you start">',
      },
    ]);
  });

  it('reports every kind of block Markdown after an opening tag, indented or not, and after a tag written over several lines', () => {
    const page = unindent`
      <Steps>
      <Step>
      ## Install
      </Step>
      </Steps>

      <Cards>
        <Card
          title="Recipe"
        >
          1. First.
        </Card>
      </Cards>

      <Accordion title="Code">
      \`\`\`sh
      npm ci
      \`\`\`
      </Accordion>

      <Callout>
      > A quote.
      </Callout>

      <Callout>
      | A | B |
      </Callout>
    `;

    assert.deepStrictEqual(crowdedComponentBlocks(page), [
      {
        line: 3,
        tag: '<Step>',
      },
      {
        line: 11,
        tag: '<Card title="Recipe">',
      },
      {
        line: 16,
        tag: '<Accordion title="Code">',
      },
      {
        line: 22,
        tag: '<Callout>',
      },
      {
        line: 26,
        tag: '<Callout>',
      },
    ]);
  });

  it('passes blank lines around the block, a paragraph, a self-closing or one-line component, an HTML tag and a code example', () => {
    const page = unindent`
      <Callout title="Before you start">

      - First item.
      - Second item.

      </Callout>

      <Callout type="warn">
        The hook's own time limit is derived from the longest timeout.
      </Callout>

      <HookFlow />

      <Callout>One line.</Callout>
      - A list after the component.

      <details>
      - Not a component.
      </details>

      \`\`\`mdx
      <Callout>
      - Shown, not rendered.
      </Callout>
      \`\`\`
    `;

    assert.deepStrictEqual(crowdedComponentBlocks(page), []);
  });
});
