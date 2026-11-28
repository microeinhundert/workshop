import { ruleTester } from '#src/rule-tester.ts';
import { noInlineParameterTypes } from '#src/rules/no-inline-parameter-types.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'inlineParameterType',
};

ruleTester.run('studio/no-inline-parameter-types', noInlineParameterTypes, {
  invalid: [
    {
      code: 'function f(options: { a: string; b: string; c: string }) {}',
      errors: [ERROR],
    },
    {
      code: 'function f({ a, b, c }: { a: string; b: string; c: string }) {}',
      errors: [ERROR],
    },
    {
      code: 'function f(options: { a: string; b: string; c: string } = defaults) {}',
      errors: [ERROR],
    },
    {
      code: 'function f(options: Readonly<{ a: string; b: string; c: string }>) {}',
      errors: [ERROR],
    },
    {
      code: 'function f(options: Partial<Readonly<{ a: string; b: string; c: string }>>) {}',
      errors: [ERROR],
    },
    {
      code: 'function f(options: Base & { a: string; b: string; c: string }) {}',
      errors: [ERROR],
    },
    {
      code: 'function f(options: undefined | { a: string; b: string; c: string }) {}',
      errors: [ERROR],
    },
    {
      code: 'function f(options: { a(): void; b: string; [key: string]: string }) {}',
      errors: [ERROR],
    },
    {
      code: 'function f(options: { (): void; a: string; b: string }) {}',
      errors: [ERROR],
    },
    {
      code: 'const f = function (options: { a: string; b: string; c: string }) {};',
      errors: [ERROR],
    },
    {
      code: 'const f = (options: { a: string; b: string; c: string }) => {};',
      errors: [ERROR],
    },
    {
      code: 'class C { method(options: { a: string; b: string; c: string }) {} }',
      errors: [ERROR],
    },
    {
      code: 'const o = { method(options: { a: string; b: string; c: string }) {} };',
      errors: [ERROR],
    },
    {
      code: 'class C { constructor(options: { a: string; b: string; c: string }) {} }',
      errors: [ERROR],
    },
    {
      code: 'class C { constructor(private readonly options: { a: string; b: string; c: string }) {} }',
      errors: [ERROR],
    },
    {
      code: 'type F = (options: { a: string; b: string; c: string }) => void;',
      errors: [ERROR],
    },
    {
      code: 'interface I { method(options: { a: string; b: string; c: string }): void }',
      errors: [ERROR],
    },
    {
      code: 'interface I { (options: { a: string; b: string; c: string }): void }',
      errors: [ERROR],
    },
    {
      code: 'interface I { new (options: { a: string; b: string; c: string }): I }',
      errors: [ERROR],
    },
    {
      code: 'declare function f(options: { a: string; b: string; c: string }): void;',
      errors: [ERROR],
    },
    {
      code: 'function f(options: Array<{ a: string; b: string; c: string }>) {}',
      errors: [ERROR],
    },
  ],
  valid: [
    'function f(options: { a: string; b: string }) {}',
    'function f(options: {}) {}',
    'function f(options: Options) {}',
    'function f(options: Readonly<{ a: string; b: string }>) {}',
    'function f(options: Base & { a: string }) {}',
    'function f(...options: Options[]) {}',
    'const f = (options: Options) => {};',
    'function f(): { a: string; b: string; c: string } { return x; }',
    'interface Options { a: string; b: string; c: string }',
    'type Options = { a: string; b: string; c: string };',
    'function f(options: { a: string; b: string; c: string }[]) {}',
    'function f(options: { nested: { a: string; b: string; c: string } }) {}',
  ],
});
