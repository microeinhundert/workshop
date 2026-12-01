import { preferRecordIsEmpty } from '#src/app/lint/prefer-record-is-empty.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'recordIsEmpty',
};

ruleTester.run('studio/prefer-record-is-empty', preferRecordIsEmpty, {
  invalid: [
    {
      code: 'const none = Array.isReadonlyArrayEmpty(Struct.keys(skipped));',
      errors: [ERROR],
      name: 'the keys of a struct tested with the readonly array test',
    },
    {
      code: 'const none = Array.isArrayEmpty(Object.keys(skipped));',
      errors: [ERROR],
      name: 'the keys of Object tested with the array test',
    },
    {
      code: 'const some = Array.isReadonlyArrayNonEmpty(Record.keys(skipped));',
      errors: [ERROR],
      name: 'the keys of a record tested for being non-empty',
    },
    {
      code: "import { Array as Arr, Struct } from 'effect'; const some = Arr.isArrayNonEmpty(Struct.keys(skipped) as string[]);",
      errors: [ERROR],
      name: 'aliased imports and a type assertion',
    },
  ],
  valid: [
    'const none = Record.isEmptyReadonlyRecord(skipped);',
    'const none = Array.isReadonlyArrayEmpty(names);',
    'const none = Array.isReadonlyArrayEmpty(Struct.values(skipped));',
    'const none = Array.isReadonlyArrayEmpty(names(Struct.keys(skipped)));',
    "import { Array } from 'other'; const none = Array.isReadonlyArrayEmpty(Struct.keys(skipped));",
  ],
});
