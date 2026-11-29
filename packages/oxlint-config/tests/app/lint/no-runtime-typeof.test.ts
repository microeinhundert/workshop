import { noRuntimeTypeof } from '#src/app/lint/no-runtime-typeof.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'runtimeTypeof',
};

/**
 * Options that permit `typeof` inside type guards.
 */
const ALLOW_IN_TYPE_GUARDS = [
  {
    allowInTypeGuards: true,
  },
];

ruleTester.run('studio/no-runtime-typeof', noRuntimeTypeof, {
  invalid: [
    {
      code: 'if (typeof input === "string") use(input);',
      errors: [ERROR],
    },
    {
      code: 'if (typeof input === undefined) use(input);',
      errors: [ERROR],
    },
    {
      code: 'function isString(value: unknown): value is string { return typeof value === "string"; }',
      errors: [ERROR],
    },
    {
      code: 'function parse(value: unknown): string { if (typeof value !== "string") throw new Error(); return value; }',
      errors: [ERROR],
      options: ALLOW_IN_TYPE_GUARDS,
    },
    {
      code: 'function isString(value: unknown): value is string { const check = () => typeof value === "string"; return check(); }',
      errors: [ERROR],
      options: ALLOW_IN_TYPE_GUARDS,
    },
    {
      code: 'const isMissing = (input: unknown) => typeof input === "undefined";',
      errors: [ERROR],
      name: 'a parameter is no global to probe for',
    },
    {
      code: 'const value = read(); if (typeof value !== "undefined") use(value);',
      errors: [ERROR],
      name: 'a local binding is no global to probe for',
    },
    {
      code: 'if (typeof options.timeout === "undefined") useDefault();',
      errors: [ERROR],
      name: 'a member of a value is no global to probe for',
    },
    {
      code: 'if (typeof process.env.TOKEN === "undefined") fail();',
      errors: [ERROR],
      name: 'a member below a global is no global to probe for',
    },
  ],
  valid: [
    'const isServer = typeof document === "undefined";',
    'const hasStorage = typeof localStorage !== "undefined";',
    'if (typeof globalThis.crypto === "undefined") throw new Error("no crypto");',
    'const missing = "undefined" === typeof process;',
    'const hasWindow = typeof window !== `undefined`;',
    'const hasStorage = typeof window.localStorage !== "undefined";',
    'const value = input;',
    {
      code: 'function isString(value: unknown): value is string { return typeof value === "string"; }',
      options: ALLOW_IN_TYPE_GUARDS,
    },
    {
      code: 'const isString = (value: unknown): value is string => typeof value === "string";',
      options: ALLOW_IN_TYPE_GUARDS,
    },
    {
      code: 'function assertString(value: unknown): asserts value is string { if (typeof value !== "string") throw new Error(); }',
      options: ALLOW_IN_TYPE_GUARDS,
    },
  ],
});
