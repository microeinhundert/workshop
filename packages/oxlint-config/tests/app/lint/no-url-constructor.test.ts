import { noUrlConstructor } from '#src/app/lint/no-url-constructor.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'urlConstructor',
};

ruleTester.run('studio/no-url-constructor', noUrlConstructor, {
  invalid: [
    {
      code: "const { URL: Address } = globalThis; const url = new Address('https://example.com/path');",
      errors: [ERROR],
      name: 'a class destructured from a global owner',
    },
    {
      code: "const Address = URL; const url = new Address('https://example.com/path');",
      errors: [ERROR],
      name: 'a const alias of the class',
    },
    {
      code: "const Address = globalThis.URL; const valid = Address.canParse('https://example.com');",
      errors: [ERROR],
      name: 'a static method of a const alias',
    },
    {
      code: "const url = new URL('https://example.com/path');",
      errors: [ERROR],
      name: 'absolute URL',
    },
    {
      code: "const url = new URL('../assets', import.meta.url);",
      errors: [ERROR],
      name: 'URL relative to a base',
    },
    {
      code: "const url = new globalThis.URL('https://example.com');",
      errors: [ERROR],
      name: 'through globalThis',
    },
    {
      code: "const url = URL.parse('https://example.com');",
      errors: [ERROR],
      name: 'static parse',
    },
    {
      code: "const valid = URL.canParse('https://example.com');",
      errors: [ERROR],
      name: 'static canParse',
    },
  ],
  valid: [
    "import { Url } from 'effect/http'; const url = Url.fromString('https://example.com/path');",
    'const read = (url: URL) => url.pathname;',
    "class URL { constructor(readonly href: string) {} } const url = new URL('local');",
    "function build(URL: new (href: string) => object) { return new URL('injected'); }",
    'const href = URL.createObjectURL(blob);',
  ],
});
