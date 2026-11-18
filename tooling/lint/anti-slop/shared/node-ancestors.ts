import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Enclosing nodes of a node, innermost first, up to but excluding the program.
 */
export const ancestorsBelowProgram = (node: ESTree.Node): readonly ESTree.Node[] => {
  const { parent } = node;

  if (parent === null || parent.type === 'Program') {
    return [];
  }

  return [parent, ...ancestorsBelowProgram(parent)];
};
