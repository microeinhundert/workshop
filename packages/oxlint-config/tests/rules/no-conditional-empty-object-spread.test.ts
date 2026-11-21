import { describe, it } from '@effect/vitest';
import { assertUndefined } from '@effect/vitest/utils';

import { ruleTester } from '#src/rule-tester.ts';
import { noConditionalEmptyObjectSpread } from '#src/rules/no-conditional-empty-object-spread.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'avoid',
};

describe('studio/no-conditional-empty-object-spread metadata', () => {
  it('offers no fix, since dropping the spread changes which properties exist', () => {
    assertUndefined(noConditionalEmptyObjectSpread.meta?.fixable);
  });
});

ruleTester.run('studio/no-conditional-empty-object-spread', noConditionalEmptyObjectSpread, {
  invalid: [
    {
      code: 'const result = { ...(value !== undefined ? { value } : {}) };',
      errors: [ERROR],
    },
    {
      code: 'const result = { ...(condition ? {} : { value }) };',
      errors: [ERROR],
    },
    {
      code: 'const result = { ...(value !== undefined && { value }) };',
      errors: [
        {
          messageId: 'logical',
        },
      ],
    },
    {
      code: 'const result = { ...((condition) && ({ value })) };',
      errors: [
        {
          messageId: 'logical',
        },
      ],
    },
  ],
  valid: ['const result = { value };', 'const result = { ...values };', 'const result = condition ? { value } : {};', 'const result = { ...(overrides ?? {}) };', 'const result = { ...(enabled && overrides) };'],
});
