import { defineRule } from 'vite-plus/lint/plugins';

/**
 * Node types whose value is a function.
 */
const FUNCTION_TYPES = new Set(['ArrowFunctionExpression', 'FunctionExpression']);

/**
 * Minimal structural view of the AST nodes this rule inspects.
 */
interface SyntaxNode {
  readonly arguments?: readonly SyntaxNode[];
  readonly declarations?: readonly SyntaxNode[];
  readonly init?: null | SyntaxNode;
  readonly parent?: null | SyntaxNode;
  readonly type: string;
  readonly value?: null | SyntaxNode;
}

/**
 * Whether an expression defines a function, directly or through a wrapper such as `Effect.fn(...)(function* ...)`.
 */
const isFunctionValue = (node: null | SyntaxNode | undefined): boolean => {
  if (node === null || node === undefined) {
    return false;
  }
  if (FUNCTION_TYPES.has(node.type)) {
    return true;
  }
  if (node.type !== 'CallExpression') {
    return false;
  }
  return FUNCTION_TYPES.has(node.arguments?.at(-1)?.type ?? '');
};

/**
 * Whether a variable declaration sits at module level, optionally behind `export`.
 */
const isModuleLevel = (declaration: SyntaxNode): boolean => {
  const parent = declaration.parent;
  if (parent?.type === 'ExportNamedDeclaration') {
    return parent.parent?.type === 'Program';
  }
  return parent?.type === 'Program';
};

/**
 * The statement a comment must precede: the declaration itself or its `export` wrapper.
 */
const commentTarget = (node: SyntaxNode): SyntaxNode => {
  if (node.parent?.type === 'ExportNamedDeclaration' || node.parent?.type === 'ExportDefaultDeclaration') {
    return node.parent;
  }
  return node;
};

/**
 * Requires a multiline `/** ... *\/` block comment on every function and module-level constant.
 */
export const requireBlockComments = defineRule({
  create: (context) => {
    /**
     * Reports a node whose preceding comment is missing or not a multiline block comment.
     */
    const requireComment = (node: SyntaxNode) => {
      const target = commentTarget(node);
      const comment = context.sourceCode.getCommentsBefore(target as never).at(-1);
      if (comment?.type === 'Block' && comment.value.startsWith('*') && comment.value.includes('\n')) {
        return;
      }
      context.report({ messageId: 'missing', node: target as never });
    };

    return {
      FunctionDeclaration: (node) => {
        requireComment(node as SyntaxNode);
      },
      MethodDefinition: (node) => {
        requireComment(node as SyntaxNode);
      },
      PropertyDefinition: (node) => {
        const property = node as SyntaxNode;
        if (isFunctionValue(property.value)) {
          requireComment(property);
        }
      },
      VariableDeclaration: (node) => {
        const declaration = node as SyntaxNode;
        const definesFunction = (declaration.declarations ?? []).some((declarator) => {
          return isFunctionValue(declarator.init);
        });
        if (isModuleLevel(declaration) || definesFunction) {
          requireComment(declaration);
        }
      },
    };
  },
  meta: {
    messages: {
      missing: 'Document every function and module-level constant with a multiline /** ... */ block comment.',
    },
  },
});
