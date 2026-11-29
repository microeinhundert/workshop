import { Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isKeyOf } from '../../shared/lib/key-of.ts';
import { importedName } from '../../shared/lib/module-imports.ts';

/**
 * The module of Effect's assertion helpers.
 */
const UTILS = '@effect/vitest/utils';

/**
 * The `assert` method of Chai that checks the same as each helper of `@effect/vitest/utils`, by the helper's name. A
 * helper whose check differs has none, so it stays: `deepStrictEqual` and `notDeepStrictEqual` (Node's, which compare
 * prototypes where Chai's alias of `deepEqual` does not), `strictEqual` (`Object.is`, where Chai's uses `===` and
 * differs for `NaN` and `-0`), `throws` (whose second argument is an `Error` or a validator function, which Chai reads
 * as a constructor) and `doesNotThrow` (whose second argument is a failure message, which Chai reads as a matcher of the
 * error's message, so a converted test would pass while the function throws any other error). The helpers for Effect data (`assertSome`, `assertSuccess`, `assertExitFailure`, …), `assertEquals`
 * (which compares with `Equal.equals`), `assertTrue` (which narrows the condition it is given) and `throwsAsync` have
 * none either.
 */
const CHAI_EQUIVALENTS = {
  assertDefined: 'assert.isDefined',
  assertFalse: 'assert.isFalse',
  assertInclude: 'assert.include',
  assertInstanceOf: 'assert.instanceOf',
  assertMatch: 'assert.match',
  assertUndefined: 'assert.isUndefined',
  fail: 'assert.fail',
} satisfies {
  readonly [key: string]: string;
};

/**
 * Keeps one spelling for each assertion: a helper of `@effect/vitest/utils` that Chai's `assert` (re-exported by
 * `@effect/vitest`) checks identically is imported as that `assert` method, so the helpers left are the ones for Effect data and
 * the narrowing `assertTrue`.
 */
export const preferChaiAssert = defineRule({
  create: (context) => {
    return {
      ImportSpecifier: (node) => {
        const replacement = Option.flatMap(importedName(node), (name) => {
          return Option.map(Option.liftPredicate(name, isKeyOf(CHAI_EQUIVALENTS)), (known) => {
            return CHAI_EQUIVALENTS[known];
          });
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
