import { pipe, Predicate } from 'effect';
import type { ESTree, Variable } from 'vite-plus/lint/plugins';

import { isReassigned } from './variable-bindings.ts';

/**
 * Whether a declarator is part of a `const` declaration.
 */
const isConstDeclarator: Predicate.Predicate<ESTree.VariableDeclarator> = ({ parent }) => {
  return parent.type === 'VariableDeclaration' && parent.kind === 'const';
};

/**
 * Whether a declarator has an initializer.
 */
const hasInitializer: Predicate.Predicate<ESTree.VariableDeclarator> = ({ init }) => {
  return Predicate.isNotNull(init);
};

/**
 * Whether a declarator binds a `const` with an initializer that is never reassigned.
 */
export const isStableConst = (
  declarator: ESTree.VariableDeclarator,
  variable: Variable,
): declarator is ESTree.VariableDeclarator & {
  readonly init: ESTree.Expression;
} => {
  return pipe(isConstDeclarator, Predicate.and(hasInitializer))(declarator) && !isReassigned(variable);
};
