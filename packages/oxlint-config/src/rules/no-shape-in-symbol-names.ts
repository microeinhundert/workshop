import { pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Term that describes structure rather than ownership, banned case-insensitively in symbol names.
 */
const FORBIDDEN_SYMBOL_NAME = 'shape';

/**
 * Identifier-like nodes whose `name` is a symbol name.
 */
type NamedNode = ESTree.Node & {
  readonly name: string;
};

/**
 * Whether a symbol name contains the forbidden term in any letter case.
 */
const containsForbiddenSymbolName = (name: string): boolean => {
  return pipe(String.toLowerCase(name), String.includes(FORBIDDEN_SYMBOL_NAME));
};

/**
 * Whether an identifier names a statically accessed member owned by another value (`owner.shape`).
 */
const isBorrowedMemberName = (node: ESTree.Node): boolean => {
  const { parent } = node;

  if (Predicate.isNull(parent) || parent.type !== 'MemberExpression') {
    return false;
  }

  return parent.property === node && !parent.computed;
};

/**
 * Bans the case-insensitive substring "shape" in every JavaScript and TypeScript symbol name.
 */
export const noForbiddenTermInSymbolNames = defineRule({
  create: (context) => {
    /**
     * Reports a symbol that this code names with the forbidden term.
     */
    const reportForbiddenSymbolName = (node: NamedNode) => {
      if (!containsForbiddenSymbolName(node.name) || isBorrowedMemberName(node)) {
        return;
      }

      context.report({
        data: {
          name: node.name,
        },
        messageId: 'forbiddenSymbolName',
        node,
      });
    };

    return {
      Identifier: reportForbiddenSymbolName,
      JSXIdentifier: reportForbiddenSymbolName,
      PrivateIdentifier: reportForbiddenSymbolName,
    };
  },
  meta: {
    docs: {
      description: 'Disallow the case-insensitive substring "shape" in JavaScript, TypeScript, private, and JSX symbol names.',
    },
    messages: {
      forbiddenSymbolName: 'Rename symbol "{{name}}" for its domain role; "shape" describes structure rather than ownership.',
    },
    type: 'problem',
  },
});
