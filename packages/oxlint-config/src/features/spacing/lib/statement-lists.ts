import { Array, HashSet, pipe, Predicate, String } from 'effect';
import type { ESTree, Visitor } from 'vite-plus/lint/plugins';

/**
 * Two statements that follow each other in the same statement list.
 */
export interface AdjacentStatements {
  readonly next: ESTree.Node;
  readonly previous: ESTree.Node;
}

/**
 * Node types that count as statements of a list although their names end in neither `Statement` nor `Declaration`:
 * switch cases, overload and method signatures, and the members of a class body.
 */
const OTHER_STATEMENT_TYPES = HashSet.make(
  'AccessorProperty',
  'MethodDefinition',
  'PropertyDefinition',
  'StaticBlock',
  'SwitchCase',
  'TSAbstractAccessorProperty',
  'TSAbstractMethodDefinition',
  'TSAbstractPropertyDefinition',
  'TSDeclareFunction',
  'TSIndexSignature',
  'TSMethodSignature',
);

/**
 * Whether a node type is one of a statement: a name ending in `Statement` or `Declaration`, or one of the others.
 */
const isStatementType: Predicate.Predicate<string> = pipe(
  String.endsWith('Statement'),
  Predicate.or(String.endsWith('Declaration')),
  Predicate.or((type) => {
    return HashSet.has(OTHER_STATEMENT_TYPES, type);
  }),
);

/**
 * Whether a child of a statement list takes part in spacing; a property signature, for one, does not.
 */
const isStatement = (node: ESTree.Node): boolean => {
  return isStatementType(node.type);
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
 * Visitor that hands over the pairs of adjacent statements of every statement list, one list at a time, the members of
 * a class body among them.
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
    ClassBody: (node) => {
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
