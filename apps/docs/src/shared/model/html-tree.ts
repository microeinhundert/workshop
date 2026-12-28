import { Array, Predicate, type Schema } from 'effect';

/**
 * The properties of an element: attributes as rehype names them, such as `dataLabel`.
 */
type HtmlProperties = { readonly [Name in string]: Schema.Json };

/**
 * A node of a page's HTML tree, as the parts of rehype read and write it: a text with its value, or an element with its
 * tag, properties and children.
 */
export interface HtmlNode {
  readonly children?: readonly HtmlNode[];
  readonly properties?: HtmlProperties;
  readonly tagName?: string;
  readonly type: string;
  readonly value?: string;
}

/**
 * Whether a node is an element of the tag.
 */
export const isElement = (tagName: string) => {
  return (node: HtmlNode) => {
    return node.tagName === tagName;
  };
};

/**
 * A node with each of its children replaced.
 */
export const withChildren = (node: HtmlNode, replace: (child: HtmlNode) => HtmlNode): HtmlNode => {
  if (Predicate.isUndefined(node.children)) {
    return node;
  }

  return {
    ...node,
    children: Array.map(node.children, replace),
  };
};

/**
 * A node with every outermost element of the tag in it replaced, the node itself included.
 */
export const withElements = (node: HtmlNode, tagName: string, replace: (element: HtmlNode) => HtmlNode): HtmlNode => {
  if (isElement(tagName)(node)) {
    return replace(node);
  }

  return withChildren(node, (child) => {
    return withElements(child, tagName, replace);
  });
};
