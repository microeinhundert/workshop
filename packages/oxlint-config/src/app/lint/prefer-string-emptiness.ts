import { Array, Function, Match, Option, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The comparison operators that test for equality.
 */
const EQUALITY = ['===', '=='];

/**
 * The comparison operators that test for inequality.
 */
const INEQUALITY = ['!==', '!='];

/**
 * Whether an expression is the empty string: `''`, `""` or an empty template literal.
 */
const isEmptyString = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return Predicate.isString(value) && String.isEmpty(value);
    }),
    Match.discriminator('type')('TemplateLiteral', ({ expressions, quasis }) => {
      return (
        Array.isReadonlyArrayEmpty(expressions) &&
        Array.every(quasis, (quasi) => {
          return String.isEmpty(quasi.value.raw);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The message a comparison earns: `isEmpty` for an equality with the empty string, `isNonEmpty` for an inequality,
 * none for any other comparison.
 */
const emptinessMessage = (node: ESTree.BinaryExpression): Option.Option<'isEmpty' | 'isNonEmpty'> => {
  if (!isEmptyString(node.left) && !isEmptyString(node.right)) {
    return Option.none();
  }

  if (Array.contains(EQUALITY, node.operator)) {
    return Option.some('isEmpty');
  }

  if (Array.contains(INEQUALITY, node.operator)) {
    return Option.some('isNonEmpty');
  }

  return Option.none();
};

/**
 * Requires `String.isEmpty` and `String.isNonEmpty` from `effect` instead of comparing a string with the empty string
 * (`=== ''`, `!== ''`, either side, a loose operator or an empty template literal). The named predicate also stands on
 * its own where a predicate is taken (`Array.filter(words, String.isNonEmpty)`), so no callback restates it. Files that
 * cannot import `effect` turn it off (`PRE_EFFECT_MODULE_RULES`).
 */
export const preferStringEmptiness = defineRule({
  create: (context) => {
    return {
      BinaryExpression: (node) => {
        const found = emptinessMessage(node);

        if (Option.isNone(found)) {
          return;
        }

        context.report({
          messageId: found.value,
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `String.isEmpty` or `String.isNonEmpty` from `effect` instead of comparing a string with the empty string.',
    },
    messages: {
      isEmpty:
        "Test for the empty string with `String.isEmpty(value)` from `effect`, not `=== ''`; where a predicate is taken, pass `String.isEmpty` itself. For a value that may be `null` or `undefined`, `Option.exists(Option.fromNullishOr(value), String.isEmpty)` is the exact equivalent.",
      isNonEmpty:
        "Test for a string that is not empty with `String.isNonEmpty(value)` from `effect`, not `!== ''`; where a predicate is taken, pass `String.isNonEmpty` itself (`Array.filter(words, String.isNonEmpty)`), and where the comparison narrowed a union holding `''`, write `!String.isEmpty(value)`. For a value that may be `null` or `undefined`, the exact equivalent is `!Option.exists(Option.fromNullishOr(value), String.isEmpty)`, which is true for a missing value as `!== ''` was.",
    },
    type: 'suggestion',
  },
});
