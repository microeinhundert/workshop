import { Array, Option } from 'effect';
import { flattenTree, type Folder, type Item, type Node } from 'fumadocs-core/page-tree';

import { docsSource } from '#src/shared/lib/docs-source.ts';

/**
 * A section of a tab: the name its separator gives it, empty above
 * the first separator, and its pages in the sidebar's order.
 */
export interface TabSection {
  readonly name: Node['name'];
  readonly pages: readonly Item[];
}

/**
 * The sidebar's tabs: the root folders at the top of the page tree.
 */
export const tabs = () => {
  return Array.filter(docsSource.pageTree.children, (node: Node): node is Folder => {
    return node.type === 'folder' && node.root === true;
  });
};

/**
 * The tab of the given name.
 */
export const tab = (name: string) => {
  return Option.getOrThrow(
    Array.findFirst(tabs(), (folder) => {
      return folder.name === name;
    }),
  );
};

/**
 * The sections that begin with the one of the given name, whose pages come first among the nodes.
 */
const sectionsFrom = (name: Node['name'], nodes: readonly Node[]): readonly TabSection[] => {
  const [own, rest] = Array.span(nodes, (node) => {
    return node.type !== 'separator';
  });

  const section = {
    name,
    pages: flattenTree(own),
  };

  return Array.match(rest, {
    onEmpty: () => {
      return [section];
    },
    onNonEmpty: ([separator, ...following]) => {
      return [section, ...sectionsFrom(separator.name, following)];
    },
  });
};

/**
 * The sections of a tab in the sidebar's order, the first one nameless: it holds what stands above every separator.
 */
export const sectionsOf = (folder: Folder) => {
  return sectionsFrom('', [...Array.fromNullishOr(folder.index), ...folder.children]);
};
