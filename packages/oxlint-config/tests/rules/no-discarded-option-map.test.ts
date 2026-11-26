import { ruleTester } from '#src/rule-tester.ts';
import { noDiscardedOptionMap } from '#src/rules/no-discarded-option-map.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'discardedOptionMap',
};

ruleTester.run('studio/no-discarded-option-map', noDiscardedOptionMap, {
  invalid: [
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
