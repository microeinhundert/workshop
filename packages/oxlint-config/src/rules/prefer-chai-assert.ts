import { Option, Record } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { importedName } from '../shared/module-imports.ts';

/**
 * The module of Effect's assertion helpers.
 */
const UTILS = '@effect/vitest/utils';

/**
 * The `assert` method of Chai that does what each helper of `@effect/vitest/utils` does, by the helper's name. The
 * helpers for Effect data (`assertSome`, `assertSuccess`, `assertExitFailure`, …), `assertEquals` (which compares with
 * `Equal.equals`), `assertTrue` (which narrows the condition it is given) and `throwsAsync` have none.
 */
const CHAI_EQUIVALENTS: Record.ReadonlyRecord<string, string> = {
  assertDefined: 'assert.isDefined',
  assertFalse: 'assert.isFalse',
  assertInclude: 'assert.include',
  assertInstanceOf: 'assert.instanceOf',
  assertMatch: 'assert.match',
  assertUndefined: 'assert.isUndefined',
  deepStrictEqual: 'assert.deepStrictEqual',
  doesNotThrow: 'assert.doesNotThrow',
  fail: 'assert.fail',
  notDeepStrictEqual: 'assert.notDeepStrictEqual',
  strictEqual: 'assert.strictEqual',
  throws: 'assert.throws',
};

/**
 * Keeps one spelling for each assertion: a helper of `@effect/vitest/utils` that Chai's `assert` (re-exported by
 * `@effect/vitest`) also has is imported as that `assert` method, so the helpers left are the ones for Effect data and
 * the narrowing `assertTrue`.
 */
export const preferChaiAssert = defineRule({
  create: (context) => {
    return {
      ImportSpecifier: (node) => {
        const replacement = Option.flatMap(importedName(node), (name) => {
          return Record.get(CHAI_EQUIVALENTS, name);
        });

        if (node.parent.type !== 'ImportDeclaration' || node.parent.source.value !== UTILS || Option.isNone(replacement)) {
          return;
        }

        context.report({
          data: {
            replacement: replacement.value,
          },
          messageId: 'chaiEquivalent',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the Chai assert method over the @effect/vitest/utils helper that duplicates it.',
    },
    messages: {
      chaiEquivalent: "Chai's `assert` has this helper as `{{replacement}}`; import `assert` from `@effect/vitest` and call that.",
    },
    type: 'suggestion',
  },
});
