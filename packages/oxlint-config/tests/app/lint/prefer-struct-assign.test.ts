import { assert, describe, it } from '@effect/vitest';

import { preferStructAssign } from '#src/app/lint/prefer-struct-assign.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'assign',
};

describe('house/prefer-struct-assign metadata', () => {
  it('offers no fix, since the replacement needs the `Struct` import', () => {
    assert.isUndefined(preferStructAssign.meta?.fixable);
  });
});

ruleTester.run('house/prefer-struct-assign', preferStructAssign, {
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
    {
      code: 'const merge = (saved: Partial<Limits>, overrides: Limits) => ({ ...saved, ...overrides });',
      errors: [ERROR],
      name: 'partial defaults under whole overrides, whose keys stay required',
    },
    {
      code: 'const merge = (saved: Limits, overrides: Readonly<Limits>) => ({ ...saved, ...overrides });',
      errors: [ERROR],
      name: 'whole overrides in another wrapper',
    },
    {
      code: 'type Partial<Value> = Value; const merge = (saved: Limits, overrides: Partial<Limits>) => ({ ...saved, ...overrides });',
      errors: [ERROR],
      name: 'a type of the module named as the utility type',
    },
    {
      code: 'const limits = { ...saved, ...overrides };',
      errors: [
        {
          message:
            'This object only merges two objects. Use `Struct.assign(first, second)` from `effect`, where the second wins on shared keys, as with the spreads; narrow an operand that may be `undefined` before merging. `Struct.assign` types an optional key of the second object as optional in the result, also over a required one, so where the second object leaves keys out, annotate its binding `Partial<…>` and keep the spreads, which this rule allows then.',
        },
      ],
      name: 'the message names the form for overrides with optional keys',
    },
  ],
  valid: [
    'const merged = Struct.assign(defaults, overrides);',
    'const copy = { ...value };',
    'const extended = { ...value, extra: 1 };',
    'const merged = { ...first, ...second, ...third };',
    'const list = [...first, ...second];',
    {
      code: 'const merge = (saved: Limits, overrides: Partial<Limits>): Limits => ({ ...saved, ...overrides });',
      name: 'overrides typed as partial, whose keys Struct.assign would make optional in the result',
    },
    {
      code: 'const merge = (saved: Limits, overrides: Readonly<Partial<Limits>>): Limits => ({ ...saved, ...overrides });',
      name: 'partial overrides inside a wrapper that keeps their keys',
    },
    {
      code: 'const overrides: Partial<Limits> = narrowing(); const limits: Limits = { ...saved, ...overrides };',
      name: 'a variable typed as partial',
    },
  ],
});
