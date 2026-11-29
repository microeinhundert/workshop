import { Array, Function, Match, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { globalReferences, isReferenceTo, type References } from '../../shared/lib/references.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * The diagnostic of a spread that omits properties through a condition.
 */
type ConditionalSpreadMessage = 'avoid' | 'logical';

/**
 * Whether an expression spreads no properties: an empty object literal, `undefined` or `null`, through parentheses and
 * the TypeScript wrappers, or a conditional expression either of whose branches does.
 */
const isNothingBranch = (node: ESTree.Expression): boolean => {
  const branch = unwrapTypedExpression(node);

  return Match.value(branch).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.isReadonlyArrayEmpty(properties);
    }),
    Match.discriminator('type')('Literal', ({ value }) => {
      return Predicate.isNull(value);
    }),
    Match.discriminator('type')('ConditionalExpression', (conditional) => {
      return isNothingBranch(conditional.consequent) || isNothingBranch(conditional.alternate);
    }),
    Match.orElse((other) => {
      return isIdentifierNamed(other, 'undefined');
    }),
  );
};

/**
 * Whether a spread argument is a conditional expression with a branch that spreads nothing, nested conditionals
 * included.
 */
const isConditionalEmptyObjectSpread = (node: ESTree.Expression): boolean => {
  const conditional = unwrapTypedExpression(node);

  return conditional.type === 'ConditionalExpression' && isNothingBranch(conditional);
};

/**
 * Whether an expression is an object literal with properties.
 */
const isFilledObject = (node: ESTree.Expression): boolean => {
  const object = unwrapTypedExpression(node);

  return object.type === 'ObjectExpression' && Array.isReadonlyArrayNonEmpty(object.properties);
};

/**
 * Whether an expression is an object literal, through parentheses and the TypeScript wrappers.
 */
const isObjectLiteral = (node: ESTree.Expression): boolean => {
  return unwrapTypedExpression(node).type === 'ObjectExpression';
};

/**
 * Whether a spread argument is `condition && { … }` or `condition || { … }`, which spreads nothing when the condition
 * decides against the object; `overrides || {}` is a fallback, not an omission.
 */
const isLogicalObjectSpread = (node: ESTree.Expression): boolean => {
  const logical = unwrapTypedExpression(node);

  return Match.value(logical).pipe(
    Match.discriminator('type')('LogicalExpression', ({ operator, right }) => {
      return Match.value(operator).pipe(
        Match.when('&&', () => {
          return isObjectLiteral(right);
        }),
        Match.when('||', () => {
          return isFilledObject(right);
        }),
        Match.orElse(Function.constFalse),
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The diagnostic for a spread that omits properties through a condition, or none for an ordinary spread.
 */
const conditionalSpreadMessage = (node: ESTree.Expression): Option.Option<ConditionalSpreadMessage> => {
  if (isConditionalEmptyObjectSpread(node)) {
    return Option.some('avoid');
  }

  if (isLogicalObjectSpread(node)) {
    return Option.some('logical');
  }

  return Option.none();
};

/**
 * Reports an operand that omits properties through a condition.
 */
const reportConditionalSpread = (context: Context, node: ESTree.Node, operand: ESTree.Expression) => {
  const messageId = conditionalSpreadMessage(operand);

  if (Option.isNone(messageId)) {
    return;
  }

  context.report({
    messageId: messageId.value,
    node,
  });
};

/**
 * The sources an `Object.assign` call copies onto its target, which it spreads like an object literal does.
 */
const assignedSources = (references: References, call: ESTree.CallExpression): readonly ESTree.Expression[] => {
  if (!isReferenceTo(references, call.callee, ['Object.assign'])) {
    return [];
  }

  return Array.filter(Array.drop(call.arguments, 1), (argument): argument is ESTree.Expression => {
    return argument.type !== 'SpreadElement';
  });
};

/**
 * Bans conditional empty-object spreads and `&&` or `||` object spreads, in object literals and as `Object.assign`
 * sources, without changing their omission semantics.
 */
export const noConditionalEmptyObjectSpread = defineRule({
  create: (context) => {
    const references = globalReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        Array.forEach(assignedSources(references, node), (source) => {
          reportConditionalSpread(context, source, source);
        });
      },
      'ObjectExpression > SpreadElement': (node: ESTree.SpreadElement) => {
        reportConditionalSpread(context, node, node.argument);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow object spreads and Object.assign sources that omit fields by conditionally spreading an empty object, undefined, null or a falsy `&&` or `||` operand.',
    },
    messages: {
      avoid: 'This conditional spread hides property omission behind an empty object, `undefined` or `null`. Build the object in separate statements and add the property only when present.',
      logical: 'This `&&` or `||` spread hides property omission behind a falsy value. Build the object in separate statements and add the property only when present.',
    },
    type: 'suggestion',
  },
});
