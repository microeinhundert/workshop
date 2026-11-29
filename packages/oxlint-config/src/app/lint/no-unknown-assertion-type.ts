import { Array } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';

/**
 * Whether a call target is a method of `assert`: `assert.deepStrictEqual`, `assert.strictEqual`, ….
 */
const isAssertMethod = (callee: ESTree.Node): boolean => {
  return callee.type === 'MemberExpression' && isIdentifierNamed(callee.object, 'assert');
};

/**
 * Bans an `unknown` type argument on an `assert.*` call (`assert.deepStrictEqual<unknown>(actual, expected)`), which
 * widens both sides so the assertion type-checks against any expected value; the arguments' own types keep the
 * comparison honest, and a value of a wider type is decoded or narrowed before it is compared.
 */
export const noUnknownAssertionType = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        const widened = Array.filter(node.typeArguments?.params ?? [], (parameter) => {
          return parameter.type === 'TSUnknownKeyword';
        });

        if (!isAssertMethod(node.callee) || !Array.isReadonlyArrayNonEmpty(widened)) {
          return;
        }

        context.report({
          messageId: 'unknownAssertionType',
          node: Array.headNonEmpty(widened),
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow an unknown type argument on assert.* calls.',
    },
    messages: {
      unknownAssertionType: '`<unknown>` widens both sides of the assertion, so it type-checks against any expected value; drop the type argument, or decode or narrow the actual value before comparing it.',
    },
    type: 'problem',
  },
});
