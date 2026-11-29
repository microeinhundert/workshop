import { Array, Option, Predicate } from 'effect';
import type { ESTree, Variable } from 'vite-plus/lint/plugins';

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
