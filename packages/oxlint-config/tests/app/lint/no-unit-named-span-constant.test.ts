import { noUnitNamedSpanConstant } from '#src/app/lint/no-unit-named-span-constant.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * Builds the diagnostic of a constant with the given name.
 */
const error = (name: string) => {
  return {
    data: {
      name,
    },
    messageId: 'numericSpan',
  };
};

ruleTester.run('house/no-unit-named-span-constant', noUnitNamedSpanConstant, {
  invalid: [
    {
      code: 'const DEFAULT_DEBOUNCE_MILLIS = 60_000;',
      errors: [error('DEFAULT_DEBOUNCE_MILLIS')],
      name: 'a number named for milliseconds',
    },
    {
      code: 'export const POLL_INTERVAL_MS = 250;',
      errors: [error('POLL_INTERVAL_MS')],
      name: 'an exported number named for ms',
    },
    {
      code: 'const TOKEN_MARGIN_SECONDS = 60;',
      errors: [error('TOKEN_MARGIN_SECONDS')],
      name: 'seconds',
    },
    {
      code: 'const TIME_LIMIT_MINUTES: number = 20;',
      errors: [error('TIME_LIMIT_MINUTES')],
      name: 'minutes with a type annotation',
    },
    {
      code: 'const LEASE_HOURS = 2;',
      errors: [error('LEASE_HOURS')],
      name: 'hours',
    },
    {
      code: 'const WINDOW_MILLIS = 60 * 1000;',
      errors: [error('WINDOW_MILLIS')],
      name: 'arithmetic over number literals',
    },
    {
      code: 'const WINDOW_MILLIS = 5000 as const;',
      errors: [error('WINDOW_MILLIS')],
      name: 'a number with an assertion',
    },
  ],
  valid: [
    'const DEBOUNCE = Duration.millis(60_000);',
    'const DEBOUNCE_MILLIS = Duration.toMillis(DEBOUNCE);',
    "const POLL_MILLIS = '50';",
    'const RETRIES = 3;',
    'const MILLIS = 1000;',
    'const MS_PER_SECOND = 1000;',
    'const MAX_SECONDS_LEFT = 5;',
    'const timeoutMillis = 1000;',
    'let SPAN_MILLIS = 1000;',
    'const run = () => { const INNER_MILLIS = 1000; return INNER_MILLIS; };',
  ],
});
