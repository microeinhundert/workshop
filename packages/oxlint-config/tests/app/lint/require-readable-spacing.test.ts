import { requireReadableSpacing } from '#src/app/lint/require-readable-spacing.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'expectedBlankLine',
};

ruleTester.run('house/require-readable-spacing', requireReadableSpacing, {
  invalid: [
    {
      code: 'export const a = 1;\n/** Attached to b. */\nexport const b = 2;',
      errors: [
        {
          message: 'Expected a blank line before this statement; `npm run lint -- --fix` in the package inserts it.',
        },
      ],
      name: 'message that names the fix',
      output: 'export const a = 1;\n\n/** Attached to b. */\nexport const b = 2;',
    },
    {
      code: 'class A {\nreadonly a = 1;\nrun() {\ngo();\n}\nstop() {}\n}',
      errors: [ERROR, ERROR],
      name: 'methods beside a field and each other',
      output: 'class A {\nreadonly a = 1;\n\nrun() {\ngo();\n}\n\nstop() {}\n}',
    },
    {
      code: 'class A {\nreadonly a = 1;\n/** B docs. */\nreadonly b = 2;\nreadonly c = {\n};\n}',
      errors: [ERROR, ERROR],
      name: 'a documented field and a multiline field',
      output: 'class A {\nreadonly a = 1;\n\n/** B docs. */\nreadonly b = 2;\n\nreadonly c = {\n};\n}',
    },
    {
      code: 'class A {\nstatic {\ngo();\n}\nreadonly a = 1;\n}',
      errors: [ERROR],
      name: 'a static block',
      output: 'class A {\nstatic {\ngo();\n}\n\nreadonly a = 1;\n}',
    },
    {
      code: 'const a = 1;\n/** B docs. */\nconst b = 2;',
      errors: [ERROR],
      output: 'const a = 1;\n\n/** B docs. */\nconst b = 2;',
    },
    {
      code: 'const a = 1;\n// b\nconst b = 2;',
      errors: [ERROR],
      output: 'const a = 1;\n\n// b\nconst b = 2;',
    },
    {
      code: 'const a = 1;\nconst b = {\n};\nconst c = 3;',
      errors: [ERROR, ERROR],
      output: 'const a = 1;\n\nconst b = {\n};\n\nconst c = 3;',
    },
    {
      code: 'const a = 1;\nfoo(a);',
      errors: [ERROR],
      output: 'const a = 1;\n\nfoo(a);',
    },
    {
      code: 'export const a = 1;\n/** B docs. */\nexport type B = number;',
      errors: [ERROR],
      output: 'export const a = 1;\n\n/** B docs. */\nexport type B = number;',
    },
    {
      code: 'const a = 1; // trailing\n// leading\nconst b = 2;',
      errors: [ERROR],
      output: 'const a = 1; // trailing\n\n// leading\nconst b = 2;',
    },
    {
      code: 'const a = 1; foo(a);',
      errors: [ERROR],
      output: 'const a = 1;\n\n foo(a);',
    },
    {
      code: "import { a } from 'a';\nconst b = a;",
      errors: [ERROR],
      output: "import { a } from 'a';\n\nconst b = a;",
    },
    {
      code: 'function f() {\nconst a = 1;\nreturn a;\n}',
      errors: [ERROR],
      output: 'function f() {\nconst a = 1;\n\nreturn a;\n}',
    },
    {
      code: 'function f() {\nconst a = 1;\nif (a) go();\n}',
      errors: [ERROR],
      output: 'function f() {\nconst a = 1;\n\nif (a) go();\n}',
    },
    {
      code: 'function f() {\nif (ok) { go(); }\nstop();\n}',
      errors: [ERROR],
      output: 'function f() {\nif (ok) { go(); }\n\nstop();\n}',
    },
    {
      code: "const f = Effect.gen(function* () {\nconst a = yield* A;\nconst b = yield* B;\nconst dispatch = Effect.fn('dispatch')(function* () {\nyield* a;\n});\nreturn dispatch;\n});",
      errors: [ERROR, ERROR],
      output: "const f = Effect.gen(function* () {\nconst a = yield* A;\nconst b = yield* B;\n\nconst dispatch = Effect.fn('dispatch')(function* () {\nyield* a;\n});\n\nreturn dispatch;\n});",
    },
    {
      code: 'export interface A {}\nexport class B {}',
      errors: [ERROR],
      output: 'export interface A {}\n\nexport class B {}',
    },
    {
      code: 'const a = 1\n;[1].forEach(f)',
      errors: [ERROR],
      output: 'const a = 1\n\n;[1].forEach(f)',
    },
    {
      code: 'function f() {\nfoo();\nwhile (ok) go();\n}',
      errors: [ERROR],
      output: 'function f() {\nfoo();\n\nwhile (ok) go();\n}',
    },
    {
      code: 'switch (x) {\ncase 1: {\ngo();\n}\ncase 2:\nstop();\n}',
      errors: [ERROR],
      name: 'switch cases are neighbours',
      output: 'switch (x) {\ncase 1: {\ngo();\n}\n\ncase 2:\nstop();\n}',
    },
    {
      code: 'switch (x) {\ncase 1:\nfoo();\nif (ok) go();\n}',
      errors: [ERROR],
      name: 'statements of one switch case',
      output: 'switch (x) {\ncase 1:\nfoo();\n\nif (ok) go();\n}',
    },
    {
      code: 'declare module "a" {\nconst a: string;\ninterface B {}\n}',
      errors: [ERROR],
      name: 'statements of a module block',
      output: 'declare module "a" {\nconst a: string;\n\ninterface B {}\n}',
    },
    {
      code: 'function f() {\nconst a = first(xs);\nconst b = xs.map((x) => { return x + 1; });\nconst c = a;\n}',
      errors: [ERROR, ERROR],
      name: 'a binding on one line whose function body the formatter breaks over three',
      output: 'function f() {\nconst a = first(xs);\n\nconst b = xs.map((x) => { return x + 1; });\n\nconst c = a;\n}',
    },
    {
      code: 'function f() {\nconst a = 1;\nconst b = () => { /* Nothing yet. */ };\n}',
      errors: [ERROR],
      name: 'a binding on one line whose block holds only a comment, which the formatter breaks',
      output: 'function f() {\nconst a = 1;\n\nconst b = () => { /* Nothing yet. */ };\n}',
    },
    {
      code: 'function f() {\nconst a = 1;\nconst b = class { static { go(); } };\n}',
      errors: [ERROR],
      name: 'a binding on one line whose class body the formatter breaks',
      output: 'function f() {\nconst a = 1;\n\nconst b = class { static { go(); } };\n}',
    },
    {
      code: 'function f(x) {\nconst a = 1;\nconst b = () => { switch (x) {} };\n}',
      errors: [ERROR],
      name: 'a binding on one line holding a switch, whose body the formatter always breaks',
      output: 'function f(x) {\nconst a = 1;\n\nconst b = () => { switch (x) {} };\n}',
    },
    {
      code: 'class A {\nreadonly a = 1;\nreadonly b = () => { go(); };\nreadonly c = 2;\n}',
      errors: [ERROR, ERROR],
      name: 'a field on one line whose function body the formatter breaks',
      output: 'class A {\nreadonly a = 1;\n\nreadonly b = () => { go(); };\n\nreadonly c = 2;\n}',
    },
  ],
  valid: [
    'class A {\nreadonly a = 1;\nreadonly b = 2;\n\n/** C docs. */\nreadonly c = 3;\nreadonly d = 4;\n}',
    'class A {\nparse(text: string): string;\nparse(text: unknown) {\nreturn text;\n}\n}',
    'abstract class A {\nabstract run(): void;\nabstract stop(): void;\n}',
    'interface A {\nb: {\nc: string;\n};\nd: number;\n}',
    'switch (x) { case 1: foo(); }\n',
    'if (a) b();\nelse c();',
    "import { a } from 'a';\nimport { b } from 'b';\n\nexport const c = a + b;",
    'function f() {\nconst a = 1;\nconst b = 2;\n\nreturn a + b;\n}',
    'function f() { return 1; }',
    'function f(a: string): string;\nfunction f(a: number): number;\nfunction f(a: string | number) { return a; }',
    'export function f(a: string): string;\nexport function f(a: number): number;\nexport function f(a: string | number) { return a; }',
    'const f = Effect.gen(function* () {\nconst a = yield* A;\nconst b = yield* B;\n\nreturn a + b;\n});',
    'export type A = string;\n\n/** B documentation. */\nexport type B = number;',
    'function f() { if (ok) { go(); } else { stop(); } }',
    'function f() {\n// return docs\nreturn 1;\n}',
    'const a = 1;\n\n\nconst b = 2;',
    'switch (x) { case 1: case 2: go(); break; default: stop(); }',
    'const a = 1;\nconst b = 2;',
    'export const a = 1;\nexport const b = 2;',
    'const a = 1;\nlet b = 2;\nvar c = 3;',
    'function f() {\nconst a = 1;\nusing b = open();\n\nreturn a;\n}',
    'const a = 1;\nconst b = 2;\n\nconst c = 3;',
    'const a = 1; // trailing\nconst b = 2;',
    '/** Heads a group. */\nconst a = 1;\nconst b = 2;',
    "import { a } from 'a';\n\nconst b = a;\nexport const c = b;",
    // Bindings and fields whose braces the formatter keeps on one line: an empty block or class body, an object.
    'function f() {\nconst a = 1;\nconst b = () => {};\nconst c = { d: a };\nconst e = class {};\n}',
    'class A {\nreadonly a = 1;\nreadonly b = () => {};\nreadonly c = { d: 1 };\n}',
  ],
});
