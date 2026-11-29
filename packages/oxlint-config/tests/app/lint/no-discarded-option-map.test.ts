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
    {
      code: 'void Option.map(found, close);',
      errors: [ERROR],
      name: 'behind void',
    },
    {
      code: 'const release = async () => { await Option.map(found, close); };',
      errors: [ERROR],
      name: 'behind await',
    },
    {
      code: 'Option?.map(found, close);',
      errors: [ERROR],
      name: 'an optional call',
    },
    {
      code: '(Option.map(found, close) as unknown);',
      errors: [ERROR],
      name: 'behind a type assertion',
    },
    {
      code: 'count += 1, Option.map(found, close);',
      errors: [ERROR],
      name: 'in a sequence',
    },
    {
      code: "import { Option, pipe } from 'effect'; pipe(found, Option.map(close));",
      errors: [ERROR],
      name: 'the last step of a pipe',
    },
    {
      code: 'found.pipe(Option.filter(open), Option.map(close));',
      errors: [ERROR],
      name: 'the last step of a pipe method',
    },
  ],
  valid: [
    'const next = pipe(found, Option.map(read));',
    'pipe(found, Option.map(read), Option.match({ onNone: Function.constVoid, onSome: close }));',
    'void Option.match(found, { onNone: Function.constVoid, onSome: close });',
    'count += 1, Option.getOrElse(found, fallback);',
    'const next = Option.map(found, read);',
    'const read = () => { return Option.map(found, parse); };',
    'Option.match(found, { onNone: Function.constVoid, onSome: close });',
    'Array.map(items, read);',
  ],
});
