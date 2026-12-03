import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { linkFirstUses, type MarkdownNode, remarkGlossaryLinks } from '#src/shared/model/glossary-links.ts';

/**
 * A text node.
 */
const text = (value: string): MarkdownNode => {
  return {
    type: 'text',
    value,
  };
};

/**
 * A node of the given type with the given children.
 */
const parent = (type: string, children: readonly MarkdownNode[]): MarkdownNode => {
  return {
    children,
    type,
  };
};

/**
 * A link to a term's entry on the Glossary page.
 */
const termLink = (anchor: string, value: string): MarkdownNode => {
  return {
    children: [text(value)],
    type: 'link',
    url: `/docs/glossary#${anchor}`,
  };
};

/**
 * A component of a page, with the given name and children.
 */
const component = (name: null | string, type: string, children: readonly MarkdownNode[]): MarkdownNode => {
  return {
    children,
    name,
    type,
  };
};

/**
 * A page that uses a term in its first paragraph and none in its second.
 */
const page = (): MarkdownNode => {
  return parent('root', [parent('paragraph', [text('A Policy.')]), parent('paragraph', [text('Nothing here.')])]);
};

/**
 * The types of the nodes of a page's paragraph.
 */
const paragraphTypes = (tree: MarkdownNode, index: number) => {
  return Array.map(tree.children?.[index]?.children ?? [], (node) => {
    return node.type;
  });
};

/**
 * A page of the docs, as the plugin is given its file.
 */
const CONCEPTS_FILE = {
  path: '/site/content/docs/concepts/configuration.mdx',
};

describe('glossary links', () => {
  it('links the first use of each term in the prose, in either case and in the plural, and no later one', () => {
    const tree = parent('root', [parent('heading', [text('Policies and Decisions')]), parent('paragraph', [text('Each policy answers with a Decision. A Policy runs where its package managers are.')]), parent('paragraph', [text('Every Policy returns one.')])]);

    assert.deepStrictEqual(
      linkFirstUses(tree, ['Policy', 'Decision', 'Package manager']),
      parent('root', [
        parent('heading', [text('Policies and Decisions')]),
        parent('paragraph', [text('Each '), termLink('policy', 'policy'), text(' answers with a '), termLink('decision', 'Decision'), text('. A Policy runs where its '), termLink('package-manager', 'package managers'), text(' are.')]),
        parent('paragraph', [text('Every Policy returns one.')]),
      ]),
    );
  });

  it('leaves code, links, cards and words a term is only part of alone', () => {
    const code: MarkdownNode = {
      type: 'inlineCode',
      value: 'Policy',
    };

    const link: MarkdownNode = {
      children: [text('a Policy')],
      type: 'link',
      url: '/x',
    };

    const card = component('Card', 'mdxJsxFlowElement', [parent('paragraph', [text('A Stack')])]);
    const tree = parent('root', [parent('paragraph', [code, link, text(' command-policy, stacked, presets')]), card]);

    assert.deepStrictEqual(linkFirstUses(tree, ['Policy', 'Stack', 'Preset']), parent('root', [parent('paragraph', [code, link, text(' command-policy, stacked, '), termLink('preset', 'presets')]), card]));
  });

  it('passes over breaks and unnamed components, and links the prose after them', () => {
    const tree = parent('root', [
      parent('paragraph', [
        {
          type: 'break',
        },
        component(null, 'mdxJsxTextElement', [text('A Gate')]),
      ]),
    ]);

    assert.deepStrictEqual(linkFirstUses(tree, ['Gate']).children?.[0]?.children?.[1]?.children, [text('A '), termLink('gate', 'Gate')]);
  });

  it('links the terms on every page but the Glossary itself', () => {
    const transform = remarkGlossaryLinks({
      terms: ['Policy'],
    });

    assert.deepStrictEqual(paragraphTypes(transform(page(), CONCEPTS_FILE), 0), ['text', 'link', 'text']);
    assert.deepStrictEqual(paragraphTypes(transform(page(), {}), 0), ['text', 'link', 'text']);
    assert.deepStrictEqual(
      paragraphTypes(
        transform(page(), {
          path: '/site/content/docs/(guides)/glossary.mdx',
        }),
        0,
      ),
      ['text'],
    );
  });

  it('keeps every node it does not change, the same object, as fumadocs knows an embedded example by its node', () => {
    const tree = page();
    const untouched = tree.children?.[1];
    const untouchedText = untouched?.children?.[0];

    const linked = remarkGlossaryLinks({
      terms: ['Policy'],
    })(tree, CONCEPTS_FILE);

    assert.strictEqual(linked, tree);
    assert.strictEqual(linked.children?.[1], untouched);
    assert.strictEqual(linked.children?.[1]?.children?.[0], untouchedText);
  });
});
