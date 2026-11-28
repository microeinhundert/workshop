import { ruleTester } from '#src/rule-tester.ts';
import { preferChaiAssert } from '#src/rules/prefer-chai-assert.ts';

/**
 * The diagnostic of a helper that Chai's `assert` has under the given name.
 */
const chaiError = (replacement: string) => {
  return {
    data: {
      replacement,
    },
    messageId: 'chaiEquivalent',
  };
};

ruleTester.run('studio/prefer-chai-assert', preferChaiAssert, {
  invalid: [
    {
      code: "import { strictEqual } from '@effect/vitest/utils';",
      errors: [chaiError('assert.strictEqual')],
    },
    {
      code: "import { assertInclude, assertSome } from '@effect/vitest/utils';",
      errors: [chaiError('assert.include')],
    },
    {
      code: "import { assertInstanceOf as isA, assertUndefined } from '@effect/vitest/utils';",
      errors: [chaiError('assert.instanceOf'), chaiError('assert.isUndefined')],
    },
    {
      code: "import { 'deepStrictEqual' as same } from '@effect/vitest/utils';",
      errors: [chaiError('assert.deepStrictEqual')],
    },
  ],
  valid: [
    "import { assertNone, assertSome, assertSuccess, assertTrue } from '@effect/vitest/utils';",
    "import { assertEquals, throwsAsync } from '@effect/vitest/utils';",
    "import * as Utils from '@effect/vitest/utils';",
    "import { assert } from '@effect/vitest';",
    "import { strictEqual } from 'node:assert';",
  ],
});
