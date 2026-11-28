import { Array, HashSet, pipe, String } from 'effect';
import type { ESTree, Visitor } from 'vite-plus/lint/plugins';

/**
 * Two statements that follow each other in the same statement list.
 */
export interface AdjacentStatements {
  readonly next: ESTree.Node;
  readonly previous: ESTree.Node;
}

/**
 * Node types that count as statements of a list although their names end in neither `Statement` nor `Declaration`.
 */
const OTHER_STATEMENT_TYPES = HashSet.make('SwitchCase', 'TSDeclareFunction', 'TSMethodSignature');

/**
 * Whether a child of a statement list takes part in spacing; a property signature, for one, does not.
 */
const isStatement = (node: ESTree.Node): boolean => {
  return pipe(node.type, String.endsWith('Statement')) || pipe(node.type, String.endsWith('Declaration')) || HashSet.has(OTHER_STATEMENT_TYPES, node.type);
};

/**
 * Each statement of a list paired with the statement that follows it.
 */
const neighbours = (children: readonly ESTree.Node[]): readonly AdjacentStatements[] => {
  const statements = Array.filter(children, isStatement);

  return Array.zipWith(statements, Array.drop(statements, 1), (previous, next) => {
    return {
      next,
      previous,
    };
  });
};

/**
 * Listeners of the statement lists only TypeScript has: interface bodies, module blocks and type literals.
 */
const typeListListeners = (check: (children: readonly ESTree.Node[]) => void): Visitor => {
  return {
    TSInterfaceBody: (node) => {
      check(node.body);
    },
    TSModuleBlock: (node) => {
      check(node.body);
    },
    TSTypeLiteral: (node) => {
      check(node.members);
    },
  };
};

/**
 * Visitor that hands over the pairs of adjacent statements of every statement list, one list at a time.
 */
export const collectAdjacentStatements = (onList: (adjacentStatements: readonly AdjacentStatements[]) => void): Visitor => {
  /**
   * Hands over the neighbours among the children of one list.
   */
  const check = (children: readonly ESTree.Node[]) => {
    onList(neighbours(children));
  };

  return {
    ...typeListListeners(check),
    BlockStatement: (node) => {
      check(node.body);
    },
    Program: (node) => {
      check(node.body);
    },
    StaticBlock: (node) => {
      check(node.body);
    },
    SwitchCase: (node) => {
      check(node.consequent);
    },
    SwitchStatement: (node) => {
      check(node.cases);
    },
  };
};
