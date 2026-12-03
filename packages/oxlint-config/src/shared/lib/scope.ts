import { Array, Match, Option, Predicate } from 'effect';
import type { ESTree, Scope, SourceCode, Variable } from 'vite-plus/lint/plugins';

import type { IdentifierNode } from './node-types.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * Variable named `name` in the scope or the nearest enclosing scope that declares it.
 */
const variableInScope = (scope: null | Scope, name: string): Option.Option<Variable> => {
  if (Predicate.isNull(scope)) {
    return Option.none();
  }

  return Option.orElse(Option.fromUndefinedOr(scope.set.get(name)), () => {
    return variableInScope(scope.upper, name);
  });
};

/**
 * Binding a name refers to at a node, found by walking the lexical scopes outward from the node: the lookup for a name
 * that no identifier node of the code spells, such as the local name of an import. `resolveVariable` is the same lookup
 * for an identifier.
 */
export const bindingNamedAt = (sourceCode: SourceCode, node: ESTree.Node, name: string): Option.Option<Variable> => {
  return variableInScope(sourceCode.getScope(node), name);
};

/**
 * Binding an identifier refers to, found by walking the lexical scopes outward from its use.
 */
export const resolveVariable = (sourceCode: SourceCode, identifier: IdentifierNode): Option.Option<Variable> => {
  return bindingNamedAt(sourceCode, identifier, identifier.name);
};

/**
 * Whether an identifier reads an import binding: a name that an `import` declaration binds.
 */
export const isImportBinding = (sourceCode: SourceCode, identifier: IdentifierNode): boolean => {
  return Option.exists(resolveVariable(sourceCode, identifier), (variable) => {
    return Array.some(variable.defs, (definition) => {
      return definition.type === 'ImportBinding';
    });
  });
};

/**
 * Local binding an expression names, resolved by scope rather than by identifier spelling: the binding of an identifier
 * once parentheses, assertions and `satisfies` clauses are stripped, and none for any other expression.
 */
export const resolveExpressionBinding = (sourceCode: SourceCode, node: ESTree.Argument): Option.Option<Variable> => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return resolveVariable(sourceCode, identifier);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};
