import { Array, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Whether a template literal only joins two or more values, with no text before, between or after them:
 * `` `${a}${b}` ``.
 */
const isBareJoin = (node: ESTree.TemplateLiteral): boolean => {
  return (
    Predicate.isTupleOfAtLeast(node.expressions, 2) &&
    Array.every(node.quasis, (quasi) => {
      return String.isEmpty(quasi.value.raw);
    })
  );
};

/**
 * Requires `String.concat` for a template literal that only joins strings, `` `${a}${b}` ``. A tagged template, such as
 * a `sql` query, hands its parts to its tag rather than joining them, so it is left alone. A RuleTester fixture built
 * from shared constants is joined with `String.concat` as well (`code: String.concat(IMPORT_EFFECT, STATEMENT)`); a
 * template with text of its own around the constants (`` `${IMPORT}\nconst a = 1;` ``) is not a bare join and stays
 * valid.
 */
export const preferStringConcat = defineRule({
  create: (context) => {
    return {
      TemplateLiteral: (node) => {
        if (!isBareJoin(node) || node.parent.type === 'TaggedTemplateExpression') {
          return;
        }

        context.report({
          messageId: 'concat',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `String.concat` for a template literal that only joins strings, with no text of its own.',
    },
    messages: {
      concat:
        'This template only joins strings. Use `String.concat(first, second)` from `effect`, and append further parts with `pipe(first, String.concat(second), String.concat(third))`. A RuleTester fixture composed of shared constants is joined the same way: `code: String.concat(IMPORT_EFFECT, STATEMENT)`.',
    },
    type: 'suggestion',
  },
});
