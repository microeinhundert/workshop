import { Array, Function, Match, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, type References } from '../references.ts';
import { isSyntaxWrapper } from '../typed-wrappers.ts';

/**
 * The `Match` functions that take a pattern.
 */
const MATCH_PATTERN_FUNCTIONS = ['Match.not', 'Match.when', 'Match.whenAnd', 'Match.whenOr'];

/**
 * Whether a node is a Match pattern argument or a property value or
 * element nested in one, also through parentheses and TypeScript wrappers.
 */
const isPatternPart = (references: References, node: ESTree.Node): boolean => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return false;
  }

  if (isSyntaxWrapper(parent)) {
    return isPatternPart(references, parent);
  }

  return Match.value(parent).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      const isPatternArgument = Array.some(call.arguments, (argument) => {
        return argument === node;
      });

      return isPatternArgument && isReferenceTo(references, call.callee, MATCH_PATTERN_FUNCTIONS);
    }),
    Match.discriminator('type')('Property', (property) => {
      return property.value === node && isPatternPart(references, property.parent);
    }),
    Match.discriminator('type')('ArrayExpression', (array) => {
      return isPatternPart(references, array);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an object literal is a pattern passed to `Match.when`, `Match.whenOr`, `Match.whenAnd` or `Match.not`, as
 * the argument itself or nested in it through object properties and tuple elements (`{ reason: { _tag: 'Timeout' } }`).
 */
export const isMatchPatternObject = (references: References, node: ESTree.ObjectExpression): boolean => {
  return isPatternPart(references, node);
};
