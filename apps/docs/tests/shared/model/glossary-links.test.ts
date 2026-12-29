import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { linkFirstUses, linkUsesPerSection, type MarkdownNode } from '#src/shared/model/glossary-links.ts';
import type { GlossaryTerm } from '#src/shared/model/glossary.ts';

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
 * A term's entry on the Glossary page: its heading, and what it means.
 */
const entry = (name: string, definition: string) => {
  return [parent('heading', [text(name)]), parent('paragraph', [text(definition)])];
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
 * Published terms of the given names, linked in either case.
 */
const terms = (...names: readonly string[]): readonly GlossaryTerm[] => {
  return Array.map(names, (name) => {
    return {
      definition: '',
      name,
      place: 'published',
    };
  });
};

/**
 * The term Check, which is a word of its own too, so that a page links it only with a capital.
 */
const CHECK: GlossaryTerm = {
  definition: '',
  name: 'Check',
  place: 'with a capital',
};

/**
 * A page of one paragraph with the given text.
 */
const paragraph = (value: string) => {
  return parent('root', [parent('paragraph', [text(value)])]);
};

describe('Glossary links', () => {
  it('links the first use of each term in the prose, in either case and in the plural, and no later one', () => {
    const tree = parent('root', [parent('heading', [text('Policies and Decisions')]), parent('paragraph', [text('Each policy answers with a Decision. A Policy runs where its package managers are.')]), parent('paragraph', [text('Every Policy returns one.')])]);

    assert.deepStrictEqual(
      linkFirstUses(tree, terms('Policy', 'Decision', 'Package manager')),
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

    assert.deepStrictEqual(linkFirstUses(tree, terms('Policy', 'Stack', 'Preset')), parent('root', [parent('paragraph', [code, link, text(' command-policy, stacked, '), termLink('preset', 'presets')]), card]));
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

    assert.deepStrictEqual(linkFirstUses(tree, terms('Gate')).children?.[0]?.children?.[1]?.children, [text('A '), termLink('gate', 'Gate')]);
  });

  it('links the longest of the terms that start at one word', () => {
    const tree = linkFirstUses(paragraph('Merge the release pull request.'), terms('Release', 'Release pull request'));

    assert.deepStrictEqual(tree, parent('root', [parent('paragraph', [text('Merge the '), termLink('release-pull-request', 'release pull request'), text('.')])]));
  });

  it('links a term that is linked with a capital only where the capital is the term’s and not the sentence’s', () => {
    const tree = linkFirstUses(paragraph('Check the output. Check it again: Check, then check what the Checks say.'), [CHECK]);

    assert.deepStrictEqual(tree, parent('root', [parent('paragraph', [text('Check the output. Check it again: Check, then check what the '), termLink('check', 'Checks'), text(' say.')])]));
  });

  it('links a term that is linked with a capital where a page sets the term alone in bold, and no bold sentence that starts with it', () => {
    const tree = parent('root', [parent('paragraph', [parent('strong', [text('Check the output.')])]), parent('tableCell', [parent('strong', [text('Check')])])]);

    assert.deepStrictEqual(linkFirstUses(tree, [CHECK]), parent('root', [parent('paragraph', [parent('strong', [text('Check the output.')])]), parent('tableCell', [parent('strong', [termLink('check', 'Check')])])]));
  });

  it('leaves code in bold alone, a key named like a term included', () => {
    const key: MarkdownNode = {
      type: 'inlineCode',
      value: 'check',
    };

    const tree = parent('root', [parent('paragraph', [parent('strong', [key]), text(' names it.')])]);

    assert.deepStrictEqual(linkFirstUses(tree, terms('Check')), parent('root', [parent('paragraph', [parent('strong', [key]), text(' names it.')])]));
  });

  it('links on the Glossary page the first use of each other term in every entry', () => {
    const tree = linkUsesPerSection(parent('root', [...entry('Decision', 'A Decision of a Policy.'), ...entry('Policy', 'A Policy gives a Decision.')]), terms('Decision', 'Policy'));

    assert.deepStrictEqual(
      tree,
      parent('root', [
        parent('heading', [text('Decision')]),
        parent('paragraph', [text('A Decision of a '), termLink('policy', 'Policy'), text('.')]),
        parent('heading', [text('Policy')]),
        parent('paragraph', [text('A Policy gives a '), termLink('decision', 'Decision'), text('.')]),
      ]),
    );
  });

  it('keeps every node it does not change, the same object, as fumadocs knows an embedded example by its node', () => {
    const tree = parent('root', [parent('paragraph', [text('A Policy.')]), parent('paragraph', [text('Nothing here.')])]);
    const untouched = tree.children?.[1];
    const untouchedText = untouched?.children?.[0];

    const linked = linkFirstUses(tree, terms('Policy'));

    assert.strictEqual(linked, tree);
    assert.strictEqual(linked.children?.[1], untouched);
    assert.strictEqual(linked.children?.[1]?.children?.[0], untouchedText);
  });
});
