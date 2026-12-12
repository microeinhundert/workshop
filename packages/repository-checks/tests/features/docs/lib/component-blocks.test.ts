import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { crowdedComponentBlocks } from '#src/features/docs/lib/component-blocks.ts';

describe('Component blocks', () => {
  it('reports a list line directly after a component’s opening tag and the closing tag directly after its last line', () => {
    const page = unindent`
      # Setup

      <Callout title="Before you start">
      - First item.
      - Second item.
      </Callout>
    `;

    assert.deepStrictEqual(crowdedComponentBlocks(page), [
      {
        edge: 'opening',
        line: 4,
        tag: '<Callout title="Before you start">',
      },
      {
        edge: 'closing',
        line: 6,
        tag: '</Callout>',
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
        edge: 'opening',
        line: 3,
        tag: '<Step>',
      },
      {
        edge: 'opening',
        line: 12,
        tag: '<Card title="Recipe">',
      },
      {
        edge: 'opening',
        line: 18,
        tag: '<Accordion title="Code">',
      },
      {
        edge: 'opening',
        line: 25,
        tag: '<Callout>',
      },
      {
        edge: 'opening',
        line: 30,
        tag: '<Callout>',
      },
    ]);
  });

  it('reports every kind of block Markdown before a closing tag, indented or not, a code block by its closing fence', () => {
    const page = unindent`
      <Steps>
      <Step>

      ## Install
      </Step>
      </Steps>

      <Cards>
        <Card title="Recipe">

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
        edge: 'closing',
        line: 5,
        tag: '</Step>',
      },
      {
        edge: 'closing',
        line: 12,
        tag: '</Card>',
      },
      {
        edge: 'closing',
        line: 20,
        tag: '</Accordion>',
      },
      {
        edge: 'closing',
        line: 25,
        tag: '</Callout>',
      },
      {
        edge: 'closing',
        line: 30,
        tag: '</Callout>',
      },
    ]);
  });

  it('reports block Markdown directly inside a lowercase HTML element, whose block oxfmt joins too', () => {
    const page = unindent`
      <details>
      - First item.
      - Second item.
      </details>
    `;

    assert.deepStrictEqual(crowdedComponentBlocks(page), [
      {
        edge: 'opening',
        line: 2,
        tag: '<details>',
      },
      {
        edge: 'closing',
        line: 4,
        tag: '</details>',
      },
    ]);
  });

  it('passes blank lines around the block, a paragraph, a self-closing component, a void HTML element and a code example', () => {
    const page = unindent`
      <Callout title="Before you start">

      - First item.
      - Second item.

      </Callout>

      <Callout type="warn">
        The hook's own time limit is derived from the longest timeout.
      </Callout>

      <HookFlow />

      <details>

      - Spaced.

      </details>

      <hr>
      - A list after a rule.

      \`\`\`mdx
      <Callout>
      - Shown, not rendered.
      </Callout>
      \`\`\`
    `;

    assert.deepStrictEqual(crowdedComponentBlocks(page), []);
  });

  it('reports block Markdown directly after a line holding a whole element', () => {
    const page = unindent`
      <Callout>One line.</Callout>
      - A list after the component.

      <details>

      <summary>More</summary>
      # A heading after the summary.
      </details>
    `;

    assert.deepStrictEqual(crowdedComponentBlocks(page), [
      {
        edge: 'opening',
        line: 2,
        tag: '<Callout>One line.</Callout>',
      },
      {
        edge: 'opening',
        line: 7,
        tag: '<summary>More</summary>',
      },
      {
        edge: 'closing',
        line: 8,
        tag: '</details>',
      },
    ]);
  });
});
