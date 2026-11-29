import { noDiscardedOptionMap } from '#src/app/lint/no-discarded-option-map.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'discardedOptionMap',
};

ruleTester.run('studio/no-discarded-option-map', noDiscardedOptionMap, {
  invalid: [
    {
      code: "import { Option as O } from 'effect'; O.map(found, close);",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: 'Option.map(found, close);',
      errors: [ERROR],
      name: 'data-first call as a statement',
    },
    {
      code: 'const release = () => { Option.map(found, (value) => { close(value); }); };',
      errors: [ERROR],
      name: 'in a function body',
    },
  ],
  valid: ['const next = Option.map(found, read);', 'const read = () => { return Option.map(found, parse); };', 'Option.match(found, { onNone: Function.constVoid, onSome: close });', 'Array.map(items, read);'],
});
