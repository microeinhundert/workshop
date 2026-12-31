import { Array, Option, pipe, Predicate } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { enclosingBoundary } from './function-boundary.ts';
import { isNodeOfType } from './node-types.ts';
import { resolveVariable } from './scope.ts';
import { isReassigned, variableDeclarator } from './variable-bindings.ts';

/*
 * What a `const` is bound to, asked four ways that differ in what they let through:
 *
 * - `constInitializer`: the binding has a plain name (`const name = …`); it may be declared more than once.
 * - `stableConstInitializer`: the binding is declared once and never assigned again; it may come from a pattern
 *   (`const { name } = …`), and the initializer is then the value the pattern takes apart.
 * - `localConstExpression`: as `constInitializer`, declared once and inside a function, from an identifier that reads it.
 * - `isStableConst`: as `stableConstInitializer`, asked of a declarator at hand, however often the name is declared.
 */

/**
 * Initializer of the first declaration of a binding by `const name = initializer`, a plain name.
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
 * Initializer of a binding defined once by `const`, as a plain name or in a pattern, and never reassigned.
 */
export const stableConstInitializer = (variable: Variable): Option.Option<ESTree.Expression> => {
  return Option.flatMap(variableDeclarator(variable), (declarator) => {
    if (Predicate.isNull(declarator.init) || declarator.parent.type !== 'VariableDeclaration' || declarator.parent.kind !== 'const' || isReassigned(variable)) {
      return Option.none();
    }

    return Option.some(declarator.init);
  });
};

/**
 * Whether a node is a `const` declaration.
 */
const isConstDeclaration: Predicate.Predicate<ESTree.Node> = (node): node is ESTree.VariableDeclaration => {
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
 * The expression a local `const` of a function is bound to: the sole definition
 * of the identifier, a plain name rather than a destructuring pattern.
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

/**
 * Whether a declarator is part of a `const` declaration.
 */
const isConstDeclarator: Predicate.Predicate<ESTree.VariableDeclarator> = ({ parent }) => {
  return isConstDeclaration(parent);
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
