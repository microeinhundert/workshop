import { describe, it } from '@effect/vitest';
import { assertUndefined } from '@effect/vitest/utils';

import { ruleTester } from '#src/rule-tester.ts';
import { preferStructAssign } from '#src/rules/prefer-struct-assign.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'assign',
};

describe('studio/prefer-struct-assign metadata', () => {
  it('offers no fix, since the replacement needs the `Struct` import', () => {
    assertUndefined(preferStructAssign.meta?.fixable);
  });
});

ruleTester.run('studio/prefer-struct-assign', preferStructAssign, {
  invalid: [
    {
      code: 'const merged = { ...defaults, ...overrides };',
      errors: [ERROR],
    },
    {
      code: 'const merged = { ...first(), ...(await second) };',
      errors: [ERROR],
    },
    {
      code: 'const merge = (a, b) => ({ ...a, ...b });',
      errors: [ERROR],
    },
  ],
  valid: [
    'const merged = Struct.assign(defaults, overrides);',
    'const copy = { ...value };',
    'const extended = { ...value, extra: 1 };',
    'const merged = { ...first, ...second, ...third };',
    'const list = [...first, ...second];',
  ],
});
