import { Array } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { createTypeAliasEnvironment, keywordMatcher, resolvedTypeMatches } from '../../shared/lib/type-alias-resolution.ts';

/**
 * Matches `unknown`, alone, parenthesized, in a union, through a local alias or inside a transparent wrapper.
 */
const UNKNOWN_TYPE = keywordMatcher('TSUnknownKeyword');

/**
 * The modules that export Vitest's `assert`.
 */
const VITEST_SOURCES = ['@effect/vitest', 'vite-plus/test', 'vitest'];

/**
 * Whether a call target is a method of Vitest's `assert`, imported under any name, read from a namespace import or
 * used as a global: `assert.deepStrictEqual`, `assert.strictEqual`, ….
 */
const isAssertMethod = (references: References, callee: ESTree.Node): boolean => {
  return callee.type === 'MemberExpression' && isReferenceTo(references, callee.object, ['assert']);
};

/**
 * Bans an `unknown` type argument on an `assert.*` call (`assert.deepStrictEqual<unknown>(actual, expected)`, also a
 * union with `unknown` or a local alias of it), which
 * widens both sides so the assertion type-checks against any expected value; the arguments' own types keep the
 * comparison honest, and a value of a wider type is decoded or narrowed before it is compared.
 */
export const noUnknownAssertionType = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, ...VITEST_SOURCES);
    const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);

    return {
      CallExpression: (node) => {
        const widened = Array.filter(node.typeArguments?.params ?? [], (parameter) => {
          return resolvedTypeMatches(parameter, environment, UNKNOWN_TYPE);
        });

        if (!isAssertMethod(references, node.callee) || !Array.isReadonlyArrayNonEmpty(widened)) {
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
