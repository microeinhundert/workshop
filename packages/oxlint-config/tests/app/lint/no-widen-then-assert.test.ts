import { noWidenThenAssert } from '#src/app/lint/no-widen-then-assert.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'widenThenAssert',
};

ruleTester.run('studio/no-widen-then-assert', noWidenThenAssert, {
  invalid: [
    {
      code: "const source = { id: 'second' }; const widened: unknown = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to unknown',
    },
    {
      code: "const source = { id: 'second' }; const widened: any = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to any',
    },
    {
      code: "const source = { id: 'second' }; const widened = source as unknown; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an as assertion widening the initializer',
    },
    {
      code: "const source = { id: 'second' }; const widened = <unknown>source; const parsed = <{ readonly id: string }>widened;",
      errors: [ERROR],
      name: 'angle-bracket assertions',
    },
    {
      code: "const source = { id: 'second' }; const widened: object = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to object',
    },
    {
      code: "const source = { id: 'second' }; const widened = source as object; const parsed = widened as readonly string[];",
      errors: [ERROR],
      name: 'an assertion widening to object, narrowed to an array',
    },
    {
      code: "const source = { id: 'second' }; const widened: Record<string, unknown> = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to an open record',
    },
    {
      code: "const source = { id: 'second' }; const widened: { [key: string]: unknown } = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to an open index signature',
    },
    {
      code: "const source = { id: 'second' }; const widened: Readonly<Record<string, unknown>> = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to a readonly open record',
    },
    {
      code: "const source = { id: 'second' }; const widened: unknown = source; const parsed = (widened satisfies unknown) as { readonly id: string };",
      errors: [ERROR],
      name: 'satisfies on the asserted expression',
    },
    {
      code: "const source = { id: 'second' }; const widened: unknown = source; const parsed = widened! as { readonly id: string };",
      errors: [ERROR],
      name: 'a non-null assertion on the asserted expression',
    },
    {
      code: 'const widened: unknown = [1, 2]; const parsed = widened as readonly number[];',
      errors: [ERROR],
      name: 'an array literal as evidence',
    },
    {
      code: "const widened: unknown = 'ready'; const parsed = widened as 'ready';",
      errors: [ERROR],
      name: 'a literal as evidence',
    },
    {
      code: 'const source: Item = load(); const widened: unknown = source; const parsed = widened as Item;',
      errors: [ERROR],
      name: 'an annotated const as evidence',
    },
    {
      code: 'const read = (source: Item) => { const widened: unknown = source; return widened as Item; };',
      errors: [ERROR],
      name: 'an annotated arrow parameter as evidence',
    },
    {
      code: 'function read(source: Item) { const widened: unknown = source; return widened as Item; }',
      errors: [ERROR],
      name: 'an annotated function parameter as evidence',
    },
    {
      code: 'const source = load() as Item; const widened: unknown = source; const parsed = widened as Item;',
      errors: [ERROR],
      name: 'a non-broad assertion as evidence',
    },
    {
      code: "const first = { id: 'second' }; const second = first; const widened: unknown = second; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'a chain of stable consts as evidence',
    },
    {
      code: "const source = { id: 'second' }; const widened: {} = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to the empty object type',
    },
    {
      code: "const source = { id: 'second' }; const widened: Object = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to Object',
    },
    {
      code: "const source = { id: 'second' }; const widened: Readonly<object> = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to object inside a transparent wrapper',
    },
    {
      code: "const source = { id: 'second' }; const widened: NonNullable<unknown> = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'an annotation widening to unknown inside a transparent wrapper',
    },
    {
      code: 'function read(source: Item) { const widened: object = source; return widened as Item; }',
      errors: [ERROR],
      name: 'an annotated parameter restated after object',
    },
    {
      code: 'function read(...items: Item[]) { const widened: unknown = items; return widened as Item[]; }',
      errors: [ERROR],
      name: 'an annotated rest parameter as evidence',
    },
    {
      code: "const source = { id: 'second' } satisfies Item; const widened: unknown = source; const parsed = widened as Item;",
      errors: [ERROR],
      name: 'a satisfies check as evidence',
    },
    {
      code: "const source = { id: 'second' }; const widened = source! as unknown; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
      name: 'a non-null assertion on the widened value',
    },
  ],
  valid: [
    "const source = { id: 'first' }; const widened: unknown = source;",
    'declare const input: unknown; const parsed = input as { readonly id: string };',
    "const source = { id: 'first' }; let widened: unknown = source; const parsed = widened as { readonly id: string };",
    "const source = { id: 'first' }; const widened: unknown = source; const read = () => { return widened as { readonly id: string }; };",
    'const read = (source: unknown) => { const widened: unknown = source; return widened as Item; };',
    "const source = { id: 'first' }; const widened: object = source; const parsed = widened as string;",
    "const source = { id: 'first' }; const widened: unknown = source; const parsed = widened as unknown;",
    'const widened: unknown = load(); const parsed = widened as Item;',
    'const widened: unknown = load()!; const parsed = widened as Item;',
    "const source = { id: 'first' }; const widened: {} = source; const parsed = widened as {};",
    'function read(...items) { const widened: unknown = items; return widened as Item[]; }',
  ],
});
