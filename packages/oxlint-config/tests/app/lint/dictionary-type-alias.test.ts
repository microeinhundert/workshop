import { assert, describe, it } from '@effect/vitest';

import { dictionaryTypeAlias } from '#src/app/lint/dictionary-type-alias.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'dictionaryAlias',
};

ruleTester.run('house/dictionary-type-alias', dictionaryTypeAlias, {
  invalid: [
    {
      code: 'interface Names { readonly [key: string]: number }',
      errors: [ERROR],
      output: 'type Names = {\n  readonly [Key in string]: number;\n};',
    },
    {
      code: 'export interface Names<V> { [key: string]: V }',
      errors: [ERROR],
      name: 'a generic, mutable dictionary',
      output: 'export type Names<V> = {\n  [Key in string]: V;\n};',
    },
    {
      code: 'interface Counts { readonly [index: number]: string }',
      errors: [ERROR],
      name: 'a number key',
      output: 'type Counts = {\n  readonly [Key in number]: string;\n};',
    },
  ],
  valid: [
    'declare global { interface Names { readonly [key: string]: number } }',
    "declare module 'names' { interface Names { readonly [key: string]: number } }",
    'type Names = { readonly [key: string]: number };',
    'type Names = { readonly [Key in string]: number };',
    'interface Named { readonly name: string }',
    'interface Mixed { readonly [key: string]: number; readonly size: number }',
    'interface Derived extends Base { readonly [key: string]: number }',
  ],
});

describe('house/dictionary-type-alias message', () => {
  it('names the one dictionary shape that this rule and house/readonly-types both accept', () => {
    assert.include(messageOf(dictionaryTypeAlias, 'dictionaryAlias'), 'the one dictionary shape `house/readonly-types` also accepts: `type Name<V> = { readonly [Key in string]: V }`');
  });
});
