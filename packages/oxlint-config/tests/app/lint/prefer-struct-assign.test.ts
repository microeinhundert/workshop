import { assert, describe, it } from '@effect/vitest';

import { preferStructAssign } from '#src/app/lint/prefer-struct-assign.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'assign',
};

describe('studio/prefer-struct-assign metadata', () => {
  it('offers no fix, since the replacement needs the `Struct` import', () => {
    assert.isUndefined(preferStructAssign.meta?.fixable);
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
  valid: ['const merged = Struct.assign(defaults, overrides);', 'const copy = { ...value };', 'const extended = { ...value, extra: 1 };', 'const merged = { ...first, ...second, ...third };', 'const list = [...first, ...second];'],
});
