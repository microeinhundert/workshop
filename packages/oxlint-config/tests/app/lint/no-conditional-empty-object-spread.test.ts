import { assert, describe, it } from '@effect/vitest';

import { noConditionalEmptyObjectSpread } from '#src/app/lint/no-conditional-empty-object-spread.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'avoid',
};

describe('studio/no-conditional-empty-object-spread metadata', () => {
  it('offers no fix, since dropping the spread changes which properties exist', () => {
    assert.isUndefined(noConditionalEmptyObjectSpread.meta?.fixable);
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
    {
      code: 'const result = { ...(value !== undefined ? { value } : undefined) };',
      errors: [ERROR],
      name: 'an undefined branch',
    },
    {
      code: 'const result = { ...(condition ? null : { value }) };',
      errors: [ERROR],
      name: 'a null branch',
    },
    {
      code: 'const result = { ...(first ? { first } : second ? { second } : {}) };',
      errors: [ERROR],
      name: 'a nested conditional',
    },
    {
      code: 'const result = { ...(condition ? { value } : ({} as Partial<Result>)) };',
      errors: [ERROR],
      name: 'a branch wrapped in an assertion',
    },
    {
      code: 'const result = { ...(missing || { value }) };',
      errors: [
        {
          messageId: 'logical',
        },
      ],
      name: 'an || spread',
    },
    {
      code: 'const result = Object.assign({}, base, condition ? { value } : {});',
      errors: [ERROR],
      name: 'a conditional Object.assign source',
    },
    {
      code: 'const result = Object.assign({}, condition && { value });',
      errors: [
        {
          messageId: 'logical',
        },
      ],
      name: 'a logical Object.assign source',
    },
  ],
  valid: [
    'const result = { ...(overrides || {}) };',
    'const result = Object.assign({}, base, overrides);',
    'const result = merge({}, condition ? { value } : {});',
    'const result = { ...(condition ? { first } : second ? { second } : { third }) };',
    'const result = { value };',
    'const result = { ...values };',
    'const result = condition ? { value } : {};',
    'const result = { ...(overrides ?? {}) };',
    'const result = { ...(enabled && overrides) };',
  ],
});
