import { noReflectGet } from '#src/app/lint/no-reflect-get.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'reflectGet',
};

ruleTester.run('studio/no-reflect-get', noReflectGet, {
  invalid: [
    {
      code: 'const { get: read } = globalThis.Reflect; const value = read(owner, key);',
      errors: [ERROR],
      name: 'a method destructured from a global owner',
    },
    {
      code: 'const value = Reflect.get(owner, key);',
      errors: [ERROR],
      name: 'static access',
    },
    {
      code: "const value = Reflect['get'](owner, key);",
      errors: [ERROR],
      name: 'computed access',
    },
  ],
  valid: ['const value = owner.property;', 'const value = owner[key];', 'Reflect.set(owner, key, value);', 'const Reflect = { get() { return 1; } }; Reflect.get();', 'function read(Reflect: { get(): number }) { return Reflect.get(); }'],
});
