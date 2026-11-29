import { Array, Function, Match, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Class-name suffixes whose instances have no structural check, so `instanceof` stays their narrowing.
 */
const ERROR_CLASS_SUFFIXES = ['Error', 'Exception'];

/**
 * Whether a class name names an error class, such as `TypeError` or `DOMException`.
 */
const isErrorClassName = (name: string) => {
  return Array.some(ERROR_CLASS_SUFFIXES, (suffix) => {
    return pipe(name, String.endsWith(suffix));
  });
};

/**
 * Whether a binary expression is an `instanceof` test against something other than a named error class.
 */
const isBannedInstanceof = (node: ESTree.BinaryExpression): boolean => {
  const { right } = node;

  return Match.value(node.operator).pipe(
    Match.when('instanceof', () => {
      return right.type !== 'Identifier' || !isErrorClassName(right.name);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Bans `instanceof`, which breaks across realms and module copies; values are narrowed with `Schema.is`, `Predicate`
 * or `Match`. Error classes stay exempt, since an exception has no other check.
 */
export const noInstanceof = defineRule({
  create: (context) => {
    return {
      BinaryExpression: (node) => {
        if (!isBannedInstanceof(node)) {
          return;
        }

        context.report({
          messageId: 'instanceof',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow instanceof except against error classes; narrow with Schema.is, Predicate or Match.',
    },
    messages: {
      instanceof: 'Replace `instanceof` with `Schema.is`, a `Predicate` guard or `Match`; it fails across realms and module copies.',
    },
    type: 'problem',
  },
});
