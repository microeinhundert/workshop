import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, String } from 'effect';

import { markdownLosses } from '#src/shared/model/processed-markdown.ts';

/**
 * A table of the page, as written and as the Markdown keeps it.
 */
const TABLE = '| Preset    | What it does   |\n| --------- | -------------- |\n| `kubectl` | allows reading |';

/**
 * A code block of the page with a blank line inside, as written and as the Markdown keeps it.
 */
const CODE_BLOCK = '```console\n$ harness-kit explain\n\nDecision: deny\n```';

/**
 * A page as written: front matter, prose before an embedded card, a heading, a table, a code block, an image and a
 * component.
 */
const SOURCE = Array.join(
  [
    '---\ntitle: Commands\ndescription: Screens commands.\n---',
    'Some commands should never come from an agent.',
    '<include>../../policy-glance/commands.mdx</include>',
    '## Presets',
    TABLE,
    CODE_BLOCK,
    '![A gate run](../diagrams/gate-run.svg)',
    '<Cards>\n  <Card title="Recipe" href="/docs/recipes/kubectl-read-only" />\n</Cards>',
    '',
  ],
  '\n\n',
);

/**
 * The Markdown fumadocs-mdx keeps of {@link SOURCE}: the card written out, the heading with its id, the component's
 * lines unindented, the image at the URL the build bundled its file under.
 */
const PROCESSED = Array.join(
  [
    'Some commands should never come from an agent.',
    '<PolicyGlance guards="dangerous command lines" />',
    '## Presets [#presets]',
    TABLE,
    CODE_BLOCK,
    '![A gate run](</base/assets/gate-run-wg8IOgZW.svg>)',
    '<Cards>\n<Card title="Recipe" href="/docs/recipes/kubectl-read-only" />\n</Cards>',
    '',
  ],
  '\n\n',
);

describe('markdownLosses', () => {
  it('finds nothing lost when the Markdown keeps every heading, paragraph, table and code block of the page', () => {
    assert.deepStrictEqual(markdownLosses(SOURCE, PROCESSED), []);
  });

  it('names each block of the page the Markdown garbled or dropped, as a remark plugin that copies nodes does', () => {
    const garbled = 'Some comman\n<PolicyGlance guards="dangerous command lines" />\n\n## Presets [#presets]\n\n-- |\n| `kubectl` | allows reading |\n';

    assert.deepStrictEqual(markdownLosses(SOURCE, garbled), ['Some commands should never come from an agent.', TABLE, CODE_BLOCK]);
  });

  it('names a heading the Markdown lost, and an embed it left as written', () => {
    const unexpanded = pipe(PROCESSED, String.replace('## Presets [#presets]', ''), String.concat('\n<include>../../policy-glance/commands.mdx</include>\n'));

    assert.deepStrictEqual(markdownLosses(SOURCE, unexpanded), ['## Presets', '<include>../../policy-glance/commands.mdx</include>']);
  });
});
