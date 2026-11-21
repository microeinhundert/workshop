import { ruleTester } from '#src/rule-tester.ts';
import { noReflectApply } from '#src/rules/no-reflect-apply.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'reflectApply',
};

ruleTester.run('studio/no-reflect-apply', noReflectApply, {
  invalid: [
    {
      code: 'const value = Reflect.apply(operation, owner, args);',
      errors: [ERROR],
    },
    {
      code: "const value = Reflect['apply'](operation, owner, args);",
      errors: [ERROR],
    },
  ],
  valid: [
    'const value = operation.apply(owner, args);',
    'Reflect.get(owner, key);',
    'const Reflect = { apply() { return 1; } }; Reflect.apply();',
    'function invoke(Reflect: { apply(): number }) { return Reflect.apply(); }',
  ],
});
