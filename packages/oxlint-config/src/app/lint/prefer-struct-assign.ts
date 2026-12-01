import { Array, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Whether an object literal is made of exactly two spreads and nothing else: `{ ...a, ...b }`.
 */
const isTwoSpreadMerge = (node: ESTree.ObjectExpression): boolean => {
  return (
    Predicate.isTupleOf(node.properties, 2) &&
    Array.every(node.properties, (property) => {
      return property.type === 'SpreadElement';
    })
  );
};

/**
 * Requires `Struct.assign(a, b)` for an object literal that only merges two objects, `{ ...a, ...b }`.
 */
export const preferStructAssign = defineRule({
  create: (context) => {
    return {
      ObjectExpression: (node) => {
        if (!isTwoSpreadMerge(node)) {
          return;
        }

        context.report({
          messageId: 'assign',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Struct.assign` for an object literal that only merges two objects with spreads.',
    },
    messages: {
      assign:
        'This object only merges two objects. Use `Struct.assign(first, second)` from `effect`, where the second wins on shared keys, as with the spreads; narrow an operand that may be `undefined` before merging. `Struct.assign` types the optional keys of the second object as optional over required ones, so a merge of saved defaults with an optional narrowing does not typecheck: spread the two and add the required key as a third entry (`{ ...saved, ...narrowing, licenceMode: narrowing.licenceMode ?? saved.licenceMode }`), which this rule allows.',
    },
    type: 'suggestion',
  },
});
