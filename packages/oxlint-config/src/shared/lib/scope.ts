import { Option, Predicate } from 'effect';
import type { ESTree, Scope, SourceCode, Variable } from 'vite-plus/lint/plugins';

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
 * Binding an identifier refers to, found by walking the lexical scopes outward from its use.
 */
export const resolveVariable = (sourceCode: SourceCode, identifier: ESTree.IdentifierReference): Option.Option<Variable> => {
  return variableInScope(sourceCode.getScope(identifier), identifier.name);
};
