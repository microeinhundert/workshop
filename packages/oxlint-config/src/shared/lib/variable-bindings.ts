import { Array, Option, pipe, Predicate } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { enclosingBoundary } from './function-boundary.ts';
import { isNodeOfType } from './node-types.ts';
import { resolveVariable } from './scope.ts';

/**
 * Whether a binding is assigned again after its declaration.
 */
export const isReassigned = (variable: Variable): boolean => {
  return Array.some(variable.references, (reference) => {
    return reference.isWrite() && !reference.init;
  });
};

/**
 * Initializer of a binding declared once by `const name = initializer`.
 */
export const constInitializer = (variable: Variable): Option.Option<ESTree.Expression> => {
  return Array.findFirst(variable.defs, (definition) => {
    const { node } = definition;

    if (node.type !== 'VariableDeclarator' || definition.type !== 'Variable' || node.id.type !== 'Identifier' || Predicate.isNull(node.init)) {
      return Option.none();
    }

    if (node.parent.type !== 'VariableDeclaration' || node.parent.kind !== 'const') {
      return Option.none();
    }

    return Option.some(node.init);
  });
};

/**
 * Whether a binding is one of the given bindings, compared by identity.
 */
export const isAmongVariables = (variables: readonly Variable[], variable: Variable): boolean => {
  return Array.some(variables, (candidate) => {
    return candidate === variable;
  });
};

/**
 * Whether a node is a `const` declaration.
 */
const isConstDeclaration: Predicate.Predicate<ESTree.Node> = (node) => {
  return node.type === 'VariableDeclaration' && node.kind === 'const';
};

/**
 * Whether a node is inside a function.
 */
const isInFunction: Predicate.Predicate<ESTree.Node> = (node) => {
  return enclosingBoundary(node).type !== 'Program';
};

/**
 * Whether a declaration is a `const` inside a function.
 */
const isLocalConst: Predicate.Predicate<ESTree.Node> = pipe(isConstDeclaration, Predicate.and(isInFunction));

/**
 * The expression a local `const` of a function is bound to: the sole definition of the identifier, a plain name rather
 * than a destructuring pattern.
 */
export const localConstExpression = (sourceCode: SourceCode, identifier: ESTree.IdentifierReference): Option.Option<ESTree.Expression> => {
  return pipe(
    resolveVariable(sourceCode, identifier),
    Option.filter(({ defs }) => {
      return Predicate.isTupleOf(defs, 1);
    }),
    Option.flatMap(({ defs }) => {
      return Array.head(defs);
    }),
    Option.map(({ node }) => {
      return node;
    }),
    Option.filter(isNodeOfType('VariableDeclarator')),
    Option.filter(({ id }) => {
      return id.type === 'Identifier';
    }),
    Option.filter(({ parent }) => {
      return isLocalConst(parent);
    }),
    Option.flatMapNullishOr(({ init }) => {
      return init;
    }),
  );
};
