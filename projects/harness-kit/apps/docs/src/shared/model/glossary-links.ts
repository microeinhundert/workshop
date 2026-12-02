import { DOCS_ROUTE } from '@microeinhundert/docs/shared/model/site-paths.ts';
import { Array, Match, Option, Order, pipe, String } from 'effect';

import { GLOSSARY_FILE, termAnchor } from '#src/shared/model/glossary.ts';

/**
 * harness-kit's terms of the repository's `GLOSSARY.md`, which a page links to the Glossary where it first uses them
 * (`tests/shared/model/glossary.docs.test.ts` keeps the list equal to the glossary's).
 */
export const GLOSSARY_TERMS = ['Adapter', 'Decision', 'Gate', 'Package manager', 'Policy', 'Project', 'Preset', 'Stack', 'Touch'];

/**
 * A node of a page's Markdown syntax tree (mdast with MDX), as far as linking terms reads it. Its children are replaced
 * in place: fumadocs keys what it knows of a node (the source of an embedded example, which the Markdown for agents
 * reads) by the node itself, so a node is never copied.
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
 * The pattern of a term's other letters with its plural: `olic(?:y|ies)`, `ouch(?:es)?`, `tacks?`.
 */
const pluralForms = (rest: string) => {
  if (pipe(rest, String.endsWith('y'))) {
    return `${RegExp.escape(pipe(rest, String.slice(0, -1)))}(?:y|ies)`;
  }

  if (pipe(rest, String.endsWith('ch'))) {
    return `${RegExp.escape(rest)}(?:es)?`;
  }

  return `${RegExp.escape(rest)}s?`;
};

/**
 * The pattern of a term's uses: the term or its plural, its first letter in either case, not part of a longer word or a
 * hyphenated name. A term is a word of the glossary, its letters escaped.
 */
const usePattern = (term: string) => {
  const first = pipe(term, String.slice(0, 1));
  const upper = RegExp.escape(String.toUpperCase(first));
  const lower = RegExp.escape(String.toLowerCase(first));

  return new RegExp(`(?<![\\w-])(?:${upper}|${lower})${pluralForms(pipe(term, String.slice(1)))}(?![\\w-])`, 'u');
};

/**
 * One use of a term in a text: where it starts, the words used and the term.
 */
interface TermUse {
  readonly index: number;
  readonly term: string;
  readonly words: string;
}

/**
 * The first use of any of the terms in a text.
 */
const firstUse = (value: string, terms: readonly string[]) => {
  const uses = Array.flatMap(terms, (term) => {
    return pipe(
      value,
      String.match(usePattern(term)),
      Option.map((found): TermUse => {
        return {
          index: found.index ?? 0,
          term,
          words: found[0],
        };
      }),
      Option.toArray,
    );
  });

  return pipe(
    uses,
    Array.sortWith((use) => {
      return use.index;
    }, Order.Number),
    Array.head,
  );
};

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
const termLink = (use: TermUse): MarkdownNode => {
  return {
    children: textNodes(use.words),
    type: 'link',
    url: `${DOCS_ROUTE}/${pipe(GLOSSARY_FILE, String.replace('.mdx', ''))}#${termAnchor(use.term)}`,
  };
};

/**
 * What linking leaves of a run of nodes: the nodes, and the terms still to link.
 */
interface Linked {
  readonly nodes: readonly MarkdownNode[];
  readonly terms: readonly string[];
}

/**
 * A run of nodes left as it is, with the terms still to link.
 */
const unchanged = (nodes: readonly MarkdownNode[], terms: readonly string[]): Linked => {
  return {
    nodes,
    terms,
  };
};

/**
 * A text split at the first use of each remaining term, each use a link, and the terms still to link.
 */
const linkText = (value: string, terms: readonly string[]): Linked => {
  return Option.match(firstUse(value, terms), {
    onNone: () => {
      return unchanged(textNodes(value), terms);
    },
    onSome: (use) => {
      const rest = linkText(
        pipe(value, String.slice(use.index + use.words.length)),
        Array.filter(terms, (other) => {
          return other !== use.term;
        }),
      );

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
const linkTextNode = (node: MarkdownNode, terms: readonly string[]): Linked => {
  const value = node.value ?? '';

  if (Option.isNone(firstUse(value, terms))) {
    return unchanged([node], terms);
  }

  return linkText(value, terms);
};

/**
 * A node's children with the first use of each remaining term linked by `link`, in document order, replaced in place;
 * and the terms still to link.
 */
const linkChildren = (node: MarkdownNode, terms: readonly string[], link: (child: MarkdownNode, terms: readonly string[]) => Linked): Linked => {
  const children = Array.reduce(node.children ?? [], unchanged([], terms), (linked, child) => {
    const next = link(child, linked.terms);

    return {
      nodes: [...linked.nodes, ...next.nodes],
      terms: next.terms,
    };
  });

  node.children = children.nodes;

  return unchanged([node], children.terms);
};

/**
 * A node with the first use of each remaining term in its prose linked, and the terms still to link: a text split
 * around its uses, any other node with its children linked in place.
 */
const linkNode = (node: MarkdownNode, terms: readonly string[]): Linked => {
  if (Array.isReadonlyArrayEmpty(terms) || isUnlinked(node)) {
    return unchanged([node], terms);
  }

  return Match.value(node.type).pipe(
    Match.when('text', () => {
      return linkTextNode(node, terms);
    }),
    Match.orElse(() => {
      return linkChildren(node, terms, linkNode);
    }),
  );
};

/**
 * A page's syntax tree with the first use of each term in its prose linked to the term's entry on the Glossary page:
 * not in headings, code, links or cards, and not where the term is part of a longer word or a hyphenated name. The
 * tree is changed in place, as a remark plugin changes it.
 */
export const linkFirstUses = (tree: MarkdownNode, terms: readonly string[]): MarkdownNode => {
  linkNode(tree, terms);

  return tree;
};

/**
 * Options of {@link remarkGlossaryLinks}: the terms a page links where it first uses them.
 */
interface GlossaryLinksOptions {
  readonly terms: readonly string[];
}

/**
 * The file a remark plugin transforms, as far as it reads it: its path.
 */
interface TransformedFile {
  readonly path?: string;
}

/**
 * A remark plugin that links the first use of each glossary term on a page to its entry on the Glossary page
 * ({@link linkFirstUses}), on every page but the Glossary itself.
 */
export const remarkGlossaryLinks = ({ terms }: GlossaryLinksOptions) => {
  return (tree: MarkdownNode, file: TransformedFile): MarkdownNode => {
    if (pipe(file.path ?? '', String.endsWith(`/${GLOSSARY_FILE}`))) {
      return tree;
    }

    return linkFirstUses(tree, terms);
  };
};
