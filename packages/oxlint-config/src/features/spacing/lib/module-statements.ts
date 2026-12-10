import { Array, HashSet, Match, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { staysOnOneLine } from './blank-lines.ts';

/**
 * Node types of a function overload signature and of the overloads or implementation that may follow it.
 */
const OVERLOAD_TYPES = HashSet.make('FunctionDeclaration', 'TSDeclareFunction');

/**
 * Declaration a statement introduces, looking through `export`.
 */
const declarationOf = (statement: ESTree.Node): ESTree.Node | null => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ExportNamedDeclaration', (exported) => {
      return exported.declaration;
    }),
    Match.orElse((declaration) => {
      return declaration;
    }),
  );
};

/**
 * Statements directly in the module body, except imports.
 */
export const isModuleStatement = (statement: ESTree.Node): boolean => {
  return statement.parent?.type === 'Program' && statement.type !== 'ImportDeclaration';
};

/**
 * Function overload signatures, optionally exported.
 */
export const isOverloadSignature = (statement: ESTree.Node): boolean => {
  return declarationOf(statement)?.type === 'TSDeclareFunction';
};

/**
 * Function overload signatures or implementations, optionally exported.
 */
export const isOverloadOrImplementation = (statement: ESTree.Node): boolean => {
  const declaration = declarationOf(statement);

  return Predicate.isNotNull(declaration) && HashSet.has(OVERLOAD_TYPES, declaration.type);
};

/**
 * `const`, `let`, `var` or `using` declarations, optionally exported, written on one line where the formatter keeps
 * them.
 */
export const isSinglelineBinding = (statement: ESTree.Node, sourceCode: SourceCode): boolean => {
  return declarationOf(statement)?.type === 'VariableDeclaration' && staysOnOneLine(statement, sourceCode);
};

/**
 * Whether a comment above the statement belongs to it; a comment trailing the previous line does not.
 */
export const hasLeadingComment = (statement: ESTree.Node, sourceCode: SourceCode): boolean => {
  const previousLine = sourceCode.getTokenBefore(statement)?.loc.end.line;

  return Array.some(sourceCode.getCommentsBefore(statement), (comment) => {
    return comment.loc.start.line !== previousLine;
  });
};

/**
 * Single-line bindings without a leading comment of their own; a documented binding starts a new group.
 */
export const isUndocumentedSinglelineBinding = (statement: ESTree.Node, sourceCode: SourceCode): boolean => {
  return isSinglelineBinding(statement, sourceCode) && !hasLeadingComment(statement, sourceCode);
};
