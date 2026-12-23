import { describe } from '@effect/vitest';
import { Array } from 'effect';

import { noVariadicCallback } from '#src/app/lint/no-variadic-callback.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The functions whose second argument may be left out and which take the index an array hands them for it without a
 * type error.
 */
const OPTIONAL_SECOND = [
  'BigDecimal.ceil',
  'BigDecimal.floor',
  'BigDecimal.truncate',
  'Channel.fromIterableArray',
  'Channel.fromIteratorArray',
  'Console.dir',
  'Cron.next',
  'Cron.prev',
  'Cron.sequence',
  'Iterable.range',
  'Schedule.exponential',
  'Stream.fromIteratorSucceed',
  'String.slice',
];

describe('house/no-variadic-callback', () => {
  describe('follows a function whose second argument may be left out', () => {
    ruleTester.run('house/no-variadic-callback', noVariadicCallback, {
      invalid: [
        {
          code: 'const texts = Array.map(lines, Inspectable.toStringUnknown);',
          errors: [
            {
              message:
                '`Inspectable.toStringUnknown` takes the whitespace of its JSON as a second argument that may be left out, so a caller that passes more than the value (`Effect.forEach` and `Array.map` pass the index, directly or through a wrapper) sets it with every element. Wrap it in an arrow that forwards the value alone: `(value) => Inspectable.toStringUnknown(value)`.',
            },
          ],
          name: 'Array.map data-first, with the message whole',
        },
        {
          code: 'const texts = pipe(lines, Array.flatMap(Inspectable.toStringUnknown));',
          errors: [
            {
              messageId: 'optionalArgument',
            },
          ],
          name: 'Array.flatMap data-last',
        },
        {
          code: 'const texts = lines.map(Inspectable.toStringUnknown);',
          errors: [
            {
              messageId: 'optionalArgument',
            },
          ],
          name: 'the native map method',
        },
        ...Array.map(OPTIONAL_SECOND, (name) => {
          return {
            code: `const made = Array.map(values, ${name});`,
            errors: [
              {
                messageId: 'optionalArgument',
              },
            ],
          };
        }),
      ],
      valid: [
        'const texts = Array.map(lines, (line) => Inspectable.toStringUnknown(line));',
        'const text = Inspectable.toStringUnknown(lines);',
        'const values = Array.map(lines, Inspectable.toJson);',
        "import { Inspectable } from 'other'; const texts = lines.map(Inspectable.toStringUnknown);",
      ],
    });
  });
});
