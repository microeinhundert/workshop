import { Array, Option, Predicate } from 'effect';
import type { ESTree, Scope, SourceCode, Variable } from 'vite-plus/lint/plugins';

/**
 * An identifier of any kind, one that reads a binding or one that declares it.
 */
export type IdentifierNode = Extract<
  ESTree.Node,
  {
    readonly type: 'Identifier';
  }
>;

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
export const resolveVariable = (sourceCode: SourceCode, identifier: IdentifierNode): Option.Option<Variable> => {
  return variableInScope(sourceCode.getScope(identifier), identifier.name);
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
