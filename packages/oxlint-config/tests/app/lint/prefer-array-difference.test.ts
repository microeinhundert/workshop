import { preferArrayDifference } from '#src/app/lint/prefer-array-difference.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'arrayDifference',
};

ruleTester.run('house/prefer-array-difference', preferArrayDifference, {
  invalid: [
    {
      code: 'const left = Array.filter(names, (name) => { return !Array.contains(taken, name); });',
      errors: [ERROR],
      name: 'data-first, with a block body',
    },
    {
      code: 'const left = Array.filter(names, (name) => !Array.contains(taken, name));',
      errors: [ERROR],
      name: 'data-first, with an expression body',
    },
    {
      code: 'const left = pipe(names, Array.filter((name) => { return !Array.contains(taken, name); }));',
      errors: [ERROR],
      name: 'data-last, in a pipe',
    },
    {
      code: "import { Array as Arr } from 'effect'; const left = Arr.filter(names, (name) => { return !Arr.contains(other.names, name); });",
      errors: [ERROR],
      name: 'an aliased import and a member expression as the other array',
    },
  ],
  valid: [
    'const left = Array.difference(names, taken);',
    'const kept = Array.filter(names, (name) => { return Array.contains(taken, name); });',
    'const left = Array.filter(names, (name) => { return !Array.contains(taken, name.id); });',
    'const left = Array.filter(names, (name) => { return !Array.contains(name.aliases, name); });',
    'const left = Array.filter(names, (name, index) => { return !Array.contains(taken, name) && index > 0; });',
    'const left = Array.filter(names, (name) => { const known = taken; return !Array.contains(known, name); });',
    'const left = names.filter((name) => { return !Array.contains(taken, name); });',
    "import { Array } from 'other'; const left = Array.filter(names, (name) => { return !Array.contains(taken, name); });",
  ],
});
