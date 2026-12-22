import { Array, Function, Option, pipe, Predicate, type Schema } from 'effect';

/**
 * The properties of an element: attributes as rehype names them, such as `dataLabel`.
 */
type HtmlProperties = { readonly [Name in string]: Schema.Json };

/**
 * A node of a page's HTML tree, as the parts of rehype read and write it: a text with its value, or an element with its
 * tag, properties and children.
 */
interface HtmlNode {
  readonly children?: readonly HtmlNode[];
  readonly properties?: HtmlProperties;
  readonly tagName?: string;
  readonly type: string;
  readonly value?: string;
}

/**
 * The heads of the columns whose cells are sentences, which read without their head.
 */
const SENTENCE_HEADS: readonly string[] = ['Description', 'What it does', 'What it is'];

/**
 * The text a node holds.
 */
const textOf = (node: HtmlNode): string => {
  return node.value ?? Array.join(Array.map(node.children ?? [], textOf), '');
};

/**
 * Every element of a tag in a node, in the page's order.
 */
const elementsOf = (node: HtmlNode, tagName: string): readonly HtmlNode[] => {
  if (node.tagName === tagName) {
    return [node];
  }

  return Array.flatMap(node.children ?? [], (child) => {
    return elementsOf(child, tagName);
  });
};

/**
 * The label of a cell, the head of its column: none for the first cell, which names the row, and for a sentence.
 */
const labelAt = (heads: readonly string[], column: number) => {
  return pipe(
    Array.get(heads, column),
    Option.filter((head) => {
      return column > 0 && !Array.contains(SENTENCE_HEADS, head);
    }),
  );
};

/**
 * A node with each of its children replaced.
 */
const withChildren = (node: HtmlNode, replace: (child: HtmlNode) => HtmlNode): HtmlNode => {
  if (Predicate.isUndefined(node.children)) {
    return node;
  }

  return {
    ...node,
    children: Array.map(node.children, replace),
  };
};

/**
 * Whether a node is an element of the tag.
 */
const isElement = (tagName: string) => {
  return (node: HtmlNode) => {
    return node.tagName === tagName;
  };
};

/**
 * A row with its cells labelled from the heads of their columns. The tree holds line breaks between two cells, which
 * count for no column.
 */
const labelledRow = (heads: readonly string[], row: HtmlNode) => {
  const cells = Array.filter(row.children ?? [], isElement('td'));

  return withChildren(row, (cell) => {
    return pipe(
      Array.findFirstIndex(cells, (each) => {
        return each === cell;
      }),
      Option.flatMap((column) => {
        return labelAt(heads, column);
      }),
      Option.match({
        onNone: Function.constant(cell),
        onSome: (head) => {
          return {
            ...cell,
            properties: {
              ...cell.properties,
              dataLabel: head,
            },
          };
        },
      }),
    );
  });
};

/**
 * A part of a table with each of its rows labelled.
 */
const labelledRows = (heads: readonly string[], node: HtmlNode): HtmlNode => {
  if (isElement('tr')(node)) {
    return labelledRow(heads, node);
  }

  return withChildren(node, (child) => {
    return labelledRows(heads, child);
  });
};

/**
 * A table with the cells of its body labelled; the row of the heads themselves stays as it is.
 */
const labelledTable = (table: HtmlNode) => {
  const heads = Array.map(elementsOf(table, 'th'), textOf);

  return withChildren(table, (part) => {
    if (isElement('thead')(part)) {
      return part;
    }

    return labelledRows(heads, part);
  });
};

/**
 * A node with every table in it labelled.
 */
const labelledTables = (node: HtmlNode): HtmlNode => {
  if (isElement('table')(node)) {
    return labelledTable(node);
  }

  return withChildren(node, labelledTables);
};

/**
 * A rehype plugin that writes the head of its column on every table cell (`data-label`) that does not name its row or
 * read as a sentence, which `app.css` shows beside the cell on a phone, where a row stands as a record of its own.
 */
export const rehypeCellLabels = Function.constant(labelledTables);
