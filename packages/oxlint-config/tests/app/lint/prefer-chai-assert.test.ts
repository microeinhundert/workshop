import { preferChaiAssert } from '#src/app/lint/prefer-chai-assert.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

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
      code: "import { assertDefined, fail } from '@effect/vitest/utils';",
      errors: [chaiError('assert.isDefined'), chaiError('assert.fail')],
    },
    {
      code: "import { assertInclude, assertSome } from '@effect/vitest/utils';",
      errors: [chaiError('assert.include')],
    },
    {
      code: "import { assertInstanceOf as isA, assertUndefined } from '@effect/vitest/utils';",
      errors: [chaiError('assert.instanceOf'), chaiError('assert.isUndefined')],
    },
  ],
  valid: [
    "import { deepStrictEqual, notDeepStrictEqual, strictEqual, throws } from '@effect/vitest/utils';",
    "import { doesNotThrow } from '@effect/vitest/utils';",
    "import { 'deepStrictEqual' as same } from '@effect/vitest/utils';",
    "import { assertNone, assertSome, assertSuccess, assertTrue } from '@effect/vitest/utils';",
    "import { assertEquals, throwsAsync } from '@effect/vitest/utils';",
    "import * as Utils from '@effect/vitest/utils';",
    "import { assert } from '@effect/vitest';",
    "import { strictEqual } from 'node:assert';",
  ],
});
