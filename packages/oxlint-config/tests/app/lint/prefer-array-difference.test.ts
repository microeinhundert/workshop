import { preferArrayDifference } from '#src/app/lint/prefer-array-difference.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'arrayDifference',
};

/**
 * The diagnostic each rejected case of a custom equivalence reports.
 */
const CUSTOM_ERROR = {
  messageId: 'arrayDifferenceWith',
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
    {
      code: 'const left = Array.filter(entries, (entry) => !Array.some(other, (candidate) => sameEntry(entry, candidate)));',
      errors: [CUSTOM_ERROR],
      name: 'a custom equivalence in a negated some, with an expression body',
    },
    {
      code: 'const left = Array.filter(entries, (entry) => { return !Array.some(other, (candidate) => { return sameEntry(entry, candidate); }); });',
      errors: [CUSTOM_ERROR],
      name: 'a custom equivalence in a negated some, with block bodies',
    },
    {
      code: 'const left = pipe(entries, Array.filter((entry) => !Array.some(other, (candidate) => sameEntry(entry, candidate))));',
      errors: [CUSTOM_ERROR],
      name: 'a custom equivalence, data-last in a pipe',
    },
  ],
  valid: [
    'const left = Array.filter(entries, (entry) => Array.some(other, (candidate) => sameEntry(entry, candidate)));',
    'const left = Array.filter(entries, (entry) => !Array.some(other, (candidate) => sameEntry(candidate, entry)));',
    'const left = Array.filter(entries, (entry) => !Array.some(entry.children, (candidate) => sameEntry(entry, candidate)));',
    'const left = Array.filter(entries, (entry) => !Array.some(other, (candidate) => sameEntry(entry, candidate, strict)));',
    'const left = Array.filter(entries, (entry) => !Array.some(other, (candidate) => sameEntry(entry.id, candidate)));',
    'const left = Array.filter(entries, (entry) => !Array.some(other, isKnown));',
    'const left = Array.filter(entries, (entry) => !Array.some(other, (candidate) => sameEntry(entry, candidate)) && entry.active);',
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
