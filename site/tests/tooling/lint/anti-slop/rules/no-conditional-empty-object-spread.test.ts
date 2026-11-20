import { describe, expect, it } from 'vite-plus/test';

import { ruleTester } from '#tests/helpers/rule-tester.ts';
import { noConditionalEmptyObjectSpread } from '#tooling/lint/anti-slop/rules/no-conditional-empty-object-spread.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = { messageId: 'avoid' };

describe('anti-slop/no-conditional-empty-object-spread metadata', () => {
  it('offers no fix, since dropping the spread changes which properties exist', () => {
    expect(noConditionalEmptyObjectSpread.meta?.fixable).toBeUndefined();
  });
});

ruleTester.run('anti-slop/no-conditional-empty-object-spread', noConditionalEmptyObjectSpread, {
  invalid: [
    {
      code: 'const result = { ...(value !== undefined ? { value } : {}) };',
      errors: [ERROR],
    },
    {
      code: 'const result = { ...(condition ? {} : { value }) };',
      errors: [ERROR],
    },
  ],
  valid: ['const result = { value };', 'const result = { ...values };', 'const result = condition ? { value } : {};'],
});
