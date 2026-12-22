import { preferStringMatch } from '#src/app/lint/prefer-string-match.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import every case reads `Option` and `String` from.
 */
const IMPORT_EFFECT = "import { Option, pipe, String } from 'effect';\n";

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'stringMatch',
};

ruleTester.run('house/prefer-string-match', preferStringMatch, {
  invalid: [
    {
      code: `${IMPORT_EFFECT}const match = Option.fromNullOr(PATTERN.exec(text));`,
      errors: [
        {
          message: 'This lifts `pattern.exec(text)` into an `Option`. Write `pipe(text, String.match(pattern))` with `String` from `effect`, and read a part of the match with `Option.flatMapNullishOr((match) => match.groups)` or `match[1]`.',
        },
      ],
      name: 'a match lifted with fromNullOr, and the message names the replacement',
    },
    {
      code: `${IMPORT_EFFECT}const groups = Option.fromNullishOr(PATTERN.exec(text)?.groups);`,
      errors: [ERROR],
      name: 'the groups of a match behind an optional chain',
    },
    {
      code: `${IMPORT_EFFECT}const digits = Option.fromNullishOr(pattern.exec(escape)?.[1]);`,
      errors: [ERROR],
      name: 'a capture group by index',
    },
    {
      code: `${IMPORT_EFFECT}const number = Option.fromNullishOr((numbered.pattern.exec(line))?.groups?.number);`,
      errors: [ERROR],
      name: 'a nested member read of a parenthesized match',
    },
  ],
  valid: [
    {
      code: `${IMPORT_EFFECT}const match = pipe(text, String.match(PATTERN));`,
      name: 'String.match',
    },
    {
      code: `${IMPORT_EFFECT}const found = Option.fromNullishOr(map.get(key));`,
      name: 'another nullable value',
    },
    {
      code: `${IMPORT_EFFECT}const executed = Option.fromNullishOr(runner.exec);`,
      name: 'an exec property that is not called',
    },
    {
      code: "import { Option } from 'other'; const match = Option.fromNullOr(PATTERN.exec(text));",
      name: 'an Option that is not the one of effect',
    },
  ],
});
