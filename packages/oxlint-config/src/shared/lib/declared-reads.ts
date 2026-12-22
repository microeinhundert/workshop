import { Array } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

/**
 * The places that read one of some bindings.
 */
export const readsOf = (variables: readonly Variable[]): readonly ESTree.Node[] => {
  return Array.flatMap(variables, (variable) => {
    return Array.flatMap(variable.references, (reference) => {
      if (!reference.isRead()) {
        return [];
      }

      return [reference.identifier];
    });
  });
};

/**
 * The places that read what a declaration names, not the parameters of a function it declares.
 */
export const readsOfDeclared = (sourceCode: SourceCode, declaration: ESTree.Node): readonly ESTree.Node[] => {
  const named = Array.filter(sourceCode.getDeclaredVariables(declaration), ({ defs }) => {
    return Array.some(defs, ({ type }) => {
      return type === 'FunctionName' || type === 'Variable';
    });
  });

  return readsOf(named);
};
