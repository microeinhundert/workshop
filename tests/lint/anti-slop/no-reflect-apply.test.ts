import { ruleTester } from '#tests/lint/rule-tester.ts';
import { noReflectApplyRule } from '#tooling/lint/anti-slop/rules/no-reflect-apply.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = { messageId: 'reflectApply' };

ruleTester.run('anti-slop/no-reflect-apply', noReflectApplyRule, {
  invalid: [
    { code: 'const value = Reflect.apply(operation, owner, args);', errors: [ERROR] },
    { code: "const value = Reflect['apply'](operation, owner, args);", errors: [ERROR] },
  ],
  valid: [
    'const value = operation.apply(owner, args);',
    'Reflect.get(owner, key);',
    'const Reflect = { apply() { return 1; } }; Reflect.apply();',
    'function invoke(Reflect: { apply(): number }) { return Reflect.apply(); }',
  ],
});
