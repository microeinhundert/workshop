import { Array, Function, Match } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Whether a node is a plain literal value: a literal, or a template literal without substitutions.
 */
export const isLiteralValue = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('TemplateLiteral', ({ expressions }) => {
      return Array.isReadonlyArrayEmpty(expressions);
    }),
    Match.discriminator('type')('Literal', Function.constTrue),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether every property of an object literal is a plain key with a literal value (`{ lat: 48.1, lon: 11.6 }`).
 */
export const hasOnlyLiteralValues = (object: ESTree.ObjectExpression): boolean => {
  return Array.every(object.properties, (property) => {
    if (property.type !== 'Property' || property.computed) {
      return false;
    }

    return isLiteralValue(property.value);
  });
};

/**
 * Whether a node is an object literal that starts and ends on one line.
 */
export const isOneLineObject = (node: ESTree.Node): node is ESTree.ObjectExpression => {
  if (node.type !== 'ObjectExpression') {
    return false;
  }

  return node.loc.start.line === node.loc.end.line;
};
