import { Function, Match } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Whether a node lies inside an ambient module (`declare module '…'`, `declare global`, `declare namespace`).
 * Such declarations describe or augment types owned by another package and must keep that package's shape: an
 * interface there merges with the one it augments, so it cannot become a type alias.
 */
export const isAmbient = (node: ESTree.Node): boolean => {
  if (node.type === 'TSModuleDeclaration' && node.declare) {
    return true;
  }

  return Match.value(node).pipe(
    Match.discriminator('type')('Program', Function.constFalse),
    Match.orElse((child) => {
      return isAmbient(child.parent);
    }),
  );
};
