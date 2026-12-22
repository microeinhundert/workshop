import { noArrayLengthComparison } from '#src/app/lint/no-array-length-comparison.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rejected case: the code and the guard its report names.
 */
const rejected = (code: string, guard: string, name: string) => {
  return {
    code,
    errors: [
      {
        data: {
          guard,
        },
        messageId: 'lengthComparison',
      },
    ],
    name,
  };
};

ruleTester.run('house/no-array-length-comparison', noArrayLengthComparison, {
  invalid: [
    rejected('const items: readonly string[] = read(); const none = items.length === 0;', 'Array.isReadonlyArrayEmpty(items)', 'an empty check'),
    rejected('const items: string[] = read(); const some = items.length > 0;', 'Array.isReadonlyArrayNonEmpty(items)', 'a check for any element with >'),
    rejected('const items: string[] = read(); const some = items.length >= 1;', 'Array.isReadonlyArrayNonEmpty(items)', 'a check for any element with >='),
    rejected('const items: string[] = read(); const some = items.length !== 0;', 'Array.isReadonlyArrayNonEmpty(items)', 'a not-empty check'),
    rejected('const items: string[] = read(); const none = items.length < 1;', 'Array.isReadonlyArrayEmpty(items)', 'an empty check with <'),
    rejected('const items: string[] = read(); const none = items.length <= 0;', 'Array.isReadonlyArrayEmpty(items)', 'an empty check with <='),
    rejected('const items: string[] = read(); const pair = items.length === 2;', 'Predicate.isTupleOf(items, 2)', 'an exact count'),
    rejected('const items: string[] = read(); const other = items.length != 2;', '!Predicate.isTupleOf(items, 2)', 'a different count'),
    rejected('const items: string[] = read(); const many = items.length > 1;', 'Predicate.isTupleOfAtLeast(items, 2)', 'more than one'),
    rejected('const items: string[] = read(); const many = items.length >= 3;', 'Predicate.isTupleOfAtLeast(items, 3)', 'a lower bound'),
    rejected('const items: string[] = read(); const few = items.length < 3;', '!Predicate.isTupleOfAtLeast(items, 3)', 'an upper bound'),
    rejected('const items: string[] = read(); const few = items.length <= 3;', '!Predicate.isTupleOfAtLeast(items, 4)', 'an inclusive upper bound'),
    rejected('const items: string[] = read(); const some = 0 < items.length;', 'Array.isReadonlyArrayNonEmpty(items)', 'the number on the left'),
    rejected('const items: string[] = read(); const pair = 2 === items.length;', 'Predicate.isTupleOf(items, 2)', 'an exact count with the number on the left'),
    rejected('const some = [first, second].length > 1;', 'Predicate.isTupleOfAtLeast([first, second], 2)', 'an array literal'),
    rejected('const names = Object.keys(record); const none = names.length === 0;', 'Array.isReadonlyArrayEmpty(names)', 'a const of an array builder'),
    rejected("import { Array } from 'effect'; const pair = Array.length(items) === 2;", 'Predicate.isTupleOf(items, 2)', 'Array.length of Effect'),
    rejected("import { Array } from 'effect'; const taken = Array.filter(numbers, isTaken); const twice = taken.length >= 2;", 'Predicate.isTupleOfAtLeast(taken, 2)', 'a const bound to the result of an Array function of Effect'),
    rejected('const check = ({ arguments: args }) => args.length === 1;', 'Predicate.isTupleOf(args, 1)', 'an array destructured from the arguments of a node'),
    rejected('const { params } = node; const none = params.length === 0;', 'Array.isReadonlyArrayEmpty(params)', 'an array destructured from the params of a node'),
    rejected('const { params = [] } = node; const none = params.length === 0;', 'Array.isReadonlyArrayEmpty(params)', 'an array destructured with a default'),
    rejected('const items: string[] = read(); if (items.length > 0) { return; }', 'Array.isReadonlyArrayNonEmpty(items)', 'a condition'),
  ],
  valid: [
    {
      code: 'const { elements } = form; const none = elements.length === 0;',
      name: 'a DOM collection destructured from a form',
    },
    {
      code: 'const { name } = node; const single = name.length === 1;',
      name: 'a destructured property that no node shape shows to be an array',
    },
    {
      code: 'const items: string[] = read(); const always = items.length >= 0;',
      name: 'a comparison that is always true',
    },
    {
      code: 'const items: string[] = read(); const never = items.length < 0;',
      name: 'a comparison that is always false',
    },
    {
      code: 'const items: string[] = read(); const always = items.length > -1;',
      name: 'a negative limit',
    },
    {
      code: 'const items: string[] = read(); const never = items.length === 1.5;',
      name: 'a limit that is no whole number',
    },
    {
      code: 'const items: readonly string[] = read(); const none = Array.isReadonlyArrayEmpty(items);',
      name: 'the guard itself',
    },
    {
      code: 'const text: string = read(); const none = text.length === 0;',
      name: 'a string',
    },
    {
      code: 'const bytes: Uint8Array = read(); const small = bytes.length > 4;',
      name: 'a typed array',
    },
    {
      code: 'const touches = event.touches; const multi = touches.length > 1;',
      name: 'a list whose type the tree does not show',
    },
    {
      code: 'const some = event.touches.length > 1;',
      name: 'a DOM list',
    },
    {
      code: 'const items: string[] = read(); const same = items.length === other.length;',
      name: 'a length compared with another length',
    },
    {
      code: 'const items: string[] = read(); const next = items.length + 1;',
      name: 'a length used in arithmetic',
    },
    {
      code: 'const items: string[] = read(); const same = items.size === 2;',
      name: 'another member',
    },
    {
      code: 'const items: string[] = read(); const same = items.length === limit;',
      name: 'a length compared with a name',
    },
    {
      code: 'const items: string[] = read(); const same = Array.length(items);',
      name: 'Array.length not compared',
    },
    {
      code: "import { Array } from 'other'; const pair = Array.length(items) === 2;",
      name: 'an Array of another package',
    },
  ],
});
