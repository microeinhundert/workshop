import { Array, Match, Option, pipe, Predicate, String } from 'effect';

import { GLOSSARY_PATH, type GlossaryTerm, termAnchor } from '#src/shared/model/glossary.ts';
import { DOCS_ROUTE } from '#src/shared/model/site-paths.ts';
import { firstUse, termNamedBy, type TermUse } from '#src/shared/model/term-uses.ts';

/**
 * A node of a page's Markdown syntax tree (mdast with MDX), as far as linking terms reads it. Its
 * children are replaced in place: fumadocs keys what it knows of a node (the source of an embedded
 * example, which the Markdown for agents reads) by the node itself, so a node is never copied.
 */
export interface MarkdownNode {
  children?: readonly MarkdownNode[];
  readonly depth?: number;
  readonly name?: null | string;
  readonly type: string;
  readonly url?: string;
  readonly value?: string;
}

/**
 * The nodes whose text is never linked: headings, code, links and what is not prose.
 */
const UNLINKED_TYPES = ['code', 'definition', 'heading', 'html', 'image', 'imageReference', 'inlineCode', 'link', 'linkReference', 'mdxFlowExpression', 'mdxjsEsm', 'mdxTextExpression'];

/**
 * The components whose text is never linked: a card is a link of its own.
 */
const UNLINKED_COMPONENTS = ['Card', 'Cards'];

/**
 * A text node, none for empty text.
 */
const textNodes = (value: string): readonly MarkdownNode[] => {
  if (String.isEmpty(value)) {
    return [];
  }

  return [
    {
      type: 'text',
      value,
    },
  ];
};

/**
 * A link to a term's entry on the Glossary page, showing the words used.
 */
const termLink = ({ term, words }: Pick<TermUse, 'term' | 'words'>): MarkdownNode => {
  return {
    children: textNodes(words),
    type: 'link',
    url: `${DOCS_ROUTE}/${GLOSSARY_PATH}#${termAnchor(term.name)}`,
  };
};

/**
 * What linking leaves of a run of nodes: the nodes, and the terms still to link.
 */
interface Linked {
  readonly nodes: readonly MarkdownNode[];
  readonly terms: readonly GlossaryTerm[];
}

/**
 * A run of nodes left as it is, with the terms still to link.
 */
const unchanged = (nodes: readonly MarkdownNode[], terms: readonly GlossaryTerm[]): Linked => {
  return {
    nodes,
    terms,
  };
};

/**
 * The terms without the given one.
 */
const without = (terms: readonly GlossaryTerm[], linked: GlossaryTerm) => {
  return Array.filter(terms, (term) => {
    return term.name !== linked.name;
  });
};

/**
 * A text split at the first use of each remaining term, each use a link, and the terms still to link.
 */
const linkText = (value: string, terms: readonly GlossaryTerm[]): Linked => {
  return Option.match(firstUse(value, terms), {
    onNone: () => {
      return unchanged(textNodes(value), terms);
    },
    onSome: (use) => {
      const rest = linkText(pipe(value, String.slice(use.index + use.words.length)), without(terms, use.term));

      return {
        nodes: [...textNodes(pipe(value, String.slice(0, use.index))), termLink(use), ...rest.nodes],
        terms: rest.terms,
      };
    },
  });
};

/**
 * Whether a node is a component whose text is never linked.
 */
const isUnlinkedComponent = (node: MarkdownNode) => {
  return pipe(node.type, String.startsWith('mdxJsx')) && Array.contains(UNLINKED_COMPONENTS, node.name ?? '');
};

/**
 * Whether a node's text is left as it is: it is no prose.
 */
const isUnlinked = (node: MarkdownNode) => {
  return Array.contains(UNLINKED_TYPES, node.type) || isUnlinkedComponent(node);
};

/**
 * A text node with the first use of each remaining term linked; the node itself when it uses none.
 */
const linkTextNode = (node: MarkdownNode, terms: readonly GlossaryTerm[]): Linked => {
  const value = node.value ?? '';

  if (Option.isNone(firstUse(value, terms))) {
    return unchanged([node], terms);
  }

  return linkText(value, terms);
};

/**
 * A node's children with the first use of each remaining term linked by
 * `link`, in document order, replaced in place; and the terms still to link.
 */
const linkChildren = (node: MarkdownNode, terms: readonly GlossaryTerm[], link: (child: MarkdownNode, terms: readonly GlossaryTerm[]) => Linked): Linked => {
  const [remaining, linked] = Array.mapAccum(node.children ?? [], terms, (left, child): readonly [readonly GlossaryTerm[], readonly MarkdownNode[]] => {
    const next = link(child, left);

    return [next.terms, next.nodes];
  });

  node.children = Array.flatten(linked);

  return unchanged([node], remaining);
};

/**
 * The text of a node that holds one text and nothing else, empty for any other.
 */
const onlyText = (node: MarkdownNode) => {
  const children = node.children ?? [];

  if (!Predicate.isTupleOf(children, 1)) {
    return '';
  }

  const [only] = children;

  if (only.type !== 'text') {
    return '';
  }

  return only.value ?? '';
};

/**
 * Words in bold: a term set in bold alone, as a table of words sets it, is linked
 * whatever its place in the sentence; anything else in bold as `link` links it.
 */
const linkStrong = (node: MarkdownNode, terms: readonly GlossaryTerm[], link: (child: MarkdownNode, terms: readonly GlossaryTerm[]) => Linked): Linked => {
  const words = onlyText(node);

  return Option.match(termNamedBy(words, terms), {
    onNone: () => {
      return linkChildren(node, terms, link);
    },
    onSome: (term) => {
      node.children = [
        termLink({
          term,
          words,
        }),
      ];

      return unchanged([node], without(terms, term));
    },
  });
};

/**
 * A node with the first use of each remaining term in its prose linked, and the terms still to link: a text split
 * around its uses, any other node with its children linked in place.
 */
const linkNode = (node: MarkdownNode, terms: readonly GlossaryTerm[]): Linked => {
  if (Array.isReadonlyArrayEmpty(terms) || isUnlinked(node)) {
    return unchanged([node], terms);
  }

  return Match.value(node.type).pipe(
    Match.when('text', () => {
      return linkTextNode(node, terms);
    }),
    Match.when('strong', () => {
      return linkStrong(node, terms, linkNode);
    }),
    Match.orElse(() => {
      return linkChildren(node, terms, linkNode);
    }),
  );
};

/**
 * A page's syntax tree with the first use of each term in its prose linked to the term's entry on
 * the Glossary page: not in headings, code, links or cards, and not where the term is part of a
 * longer word or a hyphenated name. The tree is changed in place, as a remark plugin changes it.
 */
export const linkFirstUses = (tree: MarkdownNode, terms: readonly GlossaryTerm[]): MarkdownNode => {
  linkNode(tree, terms);

  return tree;
};

/**
 * The Glossary page's syntax tree with the first use of each term linked in every section, so that each entry leads to
 * the others it speaks of, but never to itself. The tree is changed in place.
 */
export const linkUsesPerSection = (tree: MarkdownNode, terms: readonly GlossaryTerm[]): MarkdownNode => {
  const [, blocks] = Array.mapAccum(tree.children ?? [], terms, (left, block): readonly [readonly GlossaryTerm[], readonly MarkdownNode[]] => {
    if (block.type !== 'heading') {
      const linked = linkNode(block, left);

      return [linked.terms, linked.nodes];
    }

    const heading = onlyText(block);

    return [
      Array.filter(terms, (term) => {
        return term.name !== heading;
      }),
      [block],
    ];
  });

  tree.children = Array.flatten(blocks);

  return tree;
};
