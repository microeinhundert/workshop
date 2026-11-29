import { noInlineParameterTypes } from '#src/app/lint/no-inline-parameter-types.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'inlineParameterType',
};

/**
 * The diagnostic each rejected component case reports.
 */
const COMPONENT_ERROR = {
  messageId: 'inlineComponentOptions',
};

ruleTester.run('studio/no-inline-parameter-types', noInlineParameterTypes, {
  invalid: [
    {
      code: 'const Card = (h, options: { title: string }) => h.div.children(options.title);',
      errors: [COMPONENT_ERROR],
    },
    {
      code: 'const Card = <Msg>(h: Html.H<Msg>, options: { readonly onClose: Msg; readonly title: string }) => { return h.div; };',
      errors: [COMPONENT_ERROR],
    },
    {
      code: 'function Card(h, { title }: Readonly<{ title: string }>) { return Page(h, title); }',
      errors: [COMPONENT_ERROR],
    },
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
    {
      code: 'function f(options: { a: string; b: string; c: string }[]) {}',
      errors: [ERROR],
      name: 'an array of an inline type',
    },
    {
      code: 'function f(options: readonly { a: string; b: string; c: string }[]) {}',
      errors: [ERROR],
      name: 'a readonly array of an inline type',
    },
    {
      code: 'function f(options: readonly [first: { a: string; b: string; c: string }, ...rest: { d: string; e: string; f: string }[]]) {}',
      errors: [ERROR, ERROR],
      name: 'tuple elements',
    },
    {
      code: 'function f(options: { nested: { a: string; b: string; c: string } }) {}',
      errors: [ERROR],
      name: 'a nested member',
    },
    {
      code: 'function f(key: keyof { a: string; b: string; c: string }) {}',
      errors: [ERROR],
      name: 'keyof an inline type',
    },
    {
      code: 'function f(): { a: string; b: string; c: string } { return x; }',
      errors: [
        {
          messageId: 'inlineResultType',
        },
      ],
      name: 'a result type',
    },
    {
      code: 'type F = () => Effect<{ a: string; b: string; c: string }>;',
      errors: [
        {
          messageId: 'inlineResultType',
        },
      ],
      name: 'a result type of a function type',
    },
  ],
  valid: [
    'function f(): { a: string; b: string } { return x; }',
    'function f(options: [{ a: string }, { b: string }]) {}',
    'const Card = (h, options: CardOptions) => h.div.children(options.title);',
    'const Card = (h, options: {}) => h.div;',
    'const card = (h, options: { a: string; b: string }) => [h.div];',
    'const f = (options: { a: string; b: string }) => options.a;',
    'function f(options: { a: string; b: string }) {}',
    'function f(options: {}) {}',
    'function f(options: Options) {}',
    'function f(options: Readonly<{ a: string; b: string }>) {}',
    'function f(options: Base & { a: string }) {}',
    'function f(...options: Options[]) {}',
    'const f = (options: Options) => {};',
    'interface Options { a: string; b: string; c: string }',
    'type Options = { a: string; b: string; c: string };',
  ],
});
