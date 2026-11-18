import { defineRule } from 'vite-plus/lint/plugins';

/**
 * Minimal structural view of a top-level statement.
 */
interface Statement {
  readonly loc: { readonly end: { readonly line: number }; readonly start: { readonly line: number } };
  readonly range: readonly [number, number];
  readonly type: string;
}

/**
 * Whether two adjacent statements may stay together without a blank line.
 */
const mayTouch = (previous: Statement, next: Statement): boolean => {
  return previous.type === 'ImportDeclaration' && next.type === 'ImportDeclaration';
};

/**
 * Requires one empty line between top-level module definitions; consecutive imports stay grouped.
 */
export const paddedModuleStatements = defineRule({
  create: (context) => {
    return {
      Program: (program) => {
        const statements = program.body as unknown as readonly Statement[];
        for (const [index, next] of statements.entries()) {
          const previous = statements[index - 1];
          if (previous === undefined || mayTouch(previous, next)) {
            continue;
          }
          const firstLineOfNext = context.sourceCode.getCommentsBefore(next as never).at(0)?.loc.start.line ?? next.loc.start.line;
          if (firstLineOfNext - previous.loc.end.line >= 2) {
            continue;
          }
          context.report({
            fix: (fixer) => {
              return fixer.insertTextAfterRange(previous.range, '\n');
            },
            messageId: 'missing',
            node: next as never,
          });
        }
      },
    };
  },
  meta: {
    fixable: 'whitespace',
    messages: {
      missing: 'Separate top-level module definitions with one empty line.',
    },
  },
});
