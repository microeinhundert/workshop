import { noEffectNumberGlobals } from '#src/app/lint/no-effect-number-globals.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'effectNumberGlobal',
};

ruleTester.run('studio/no-effect-number-globals', noEffectNumberGlobals, {
  invalid: [
    {
      code: "import { Number } from 'effect'; const widest = Number.POSITIVE_INFINITY;",
      errors: [ERROR],
    },
    {
      code: "import { Number } from 'effect'; const lowest = Number.NEGATIVE_INFINITY;",
      errors: [ERROR],
    },
    {
      code: "import { Number } from 'effect'; const safe = Number.MAX_SAFE_INTEGER;",
      errors: [ERROR],
    },
    {
      code: "import { Number as Num } from 'effect'; const whole = Num.isInteger(value);",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: "import * as Num from 'effect/Number'; const widest = Num.POSITIVE_INFINITY;",
      errors: [ERROR],
      name: 'a subpath import',
    },
  ],
  valid: [
    {
      code: "import { Number } from 'effect'; const safe = globalThis.Number.MAX_SAFE_INTEGER;",
      name: 'the global read through globalThis beside the import',
    },
    {
      code: "import { Number } from 'effect'; const widest = Number.Number.POSITIVE_INFINITY;",
      name: 'the global read through the module constructor',
    },
    "import { Number } from 'effect'; const total = Number.sum(left, right);",
    "import { Number } from 'effect'; const parsed = Number.parse(text);",
    'const widest = Number.POSITIVE_INFINITY;',
    "import { Number as Num } from 'effect'; const widest = Number.POSITIVE_INFINITY;",
    "import { Number } from 'other'; const widest = Number.POSITIVE_INFINITY;",
    "import { Number } from 'effect'; const widest = Infinity;",
  ],
});
