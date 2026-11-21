import { ruleTester } from '#src/rule-tester.ts';
import { noReflectGet } from '#src/rules/no-reflect-get.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'reflectGet',
};

ruleTester.run('studio/no-reflect-get', noReflectGet, {
  invalid: [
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
  valid: [
    'const value = owner.property;',
    'const value = owner[key];',
    'Reflect.set(owner, key, value);',
    'const Reflect = { get() { return 1; } }; Reflect.get();',
    'function read(Reflect: { get(): number }) { return Reflect.get(); }',
  ],
});
