import { requireMultilineObjects } from '#src/app/lint/require-multiline-objects.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'expectedLineBreak',
};

ruleTester.run('studio/require-multiline-objects', requireMultilineObjects, {
  invalid: [
    {
      code: 'const rows = [{ name: label, size: 1 }];',
      errors: [ERROR],
      output: 'const rows = [{\n  name: label, size: 1 }];',
      name: 'a row of an array with a value that is no literal',
    },
    {
      code: 'const a = { b: 1, c: 2 };',
      errors: [ERROR],
      output: 'const a = {\n  b: 1, c: 2 };',
    },
    {
      code: 'run({ concurrency: 8 });',
      errors: [ERROR],
      output: 'run({\n  concurrency: 8 });',
    },
    {
      code: 'const a = { ...b };',
      errors: [ERROR],
      output: 'const a = {\n  ...b };',
    },
    {
      code: 'const a = { /* note */ b: 1 };',
      errors: [ERROR],
      output: 'const a = {\n  /* note */ b: 1 };',
    },
    {
      code: 'const a = { b: { c: 1 } };',
      errors: [ERROR, ERROR],
      output: 'const a = {\n  b: {\n  c: 1 } };',
    },
    {
      code: 'type A = { readonly b: string };',
      errors: [ERROR],
      output: 'type A = {\n  readonly b: string };',
    },
    {
      code: 'const f = (handle: Handle<{ readonly item: Item }>) => handle;',
      errors: [ERROR],
      output: 'const f = (handle: Handle<{\n  readonly item: Item }>) => handle;',
    },
    {
      code: 'class A {\n  readonly options: { readonly ref: Ref } = make();\n}',
      errors: [ERROR],
      output: 'class A {\n  readonly options: {\n    readonly ref: Ref } = make();\n}',
    },
    {
      code: 'interface A { readonly b: string }',
      errors: [ERROR],
      output: 'interface A {\n  readonly b: string }',
    },
  ],
  valid: [
    'const ring = [{ lat: 48.1, lon: 11.6 }, { lat: 48.2, lon: 11.7 }];',
    "const rows = [{ name: 'a', size: 1, ready: true }];",
    'const a = {};',
    'type A = {};',
    'const a = {\n  b: 1,\n  c: 2,\n};',
    'const a = {\n  // note\n  b: 1,\n};',
    'type A = {\n  readonly b: string;\n};',
    'const f = (group: { readonly viewUrl: string }) => group;',
    'function f({ ref }: { readonly ref: Ref }) { return ref; }',
    'class A {\n  constructor(private readonly options: { readonly ref: Ref }) {}\n}',
    'const { a, b } = c;',
    'const f = ({ a }) => a;',
    'interface A {}',
    'interface A {\n  readonly b: string;\n}',
    'type A = { [K in B]: C };',
    "import { a } from 'a';",
  ],
});
