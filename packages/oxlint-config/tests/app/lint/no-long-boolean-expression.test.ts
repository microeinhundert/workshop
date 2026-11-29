import { noLongBooleanExpression } from '#src/app/lint/no-long-boolean-expression.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'name',
};

ruleTester.run('studio/no-long-boolean-expression', noLongBooleanExpression, {
  invalid: [
    {
      code: 'const isOk = (a: boolean) => { return a && b && c; };',
      errors: [ERROR],
    },
    {
      code: 'const isOk = () => a || b || c;',
      errors: [ERROR],
    },
    {
      code: 'const ok = a && (b || c);',
      errors: [ERROR],
    },
    {
      code: 'const ok = !a && !b && c;',
      errors: [ERROR],
    },
    {
      code: 'const ok = !(a || b || c);',
      errors: [ERROR],
    },
    {
      code: 'const ok = (a === 1) && (b > 2) && isFoo(c);',
      errors: [ERROR],
    },
  ],
  valid: [
    'const ok = a && b;',
    'const ok = !a;',
    'const ok = !(a && b);',
    'const ok = a ?? b ?? c;',
    'const ok = a && (b ?? c);',
    'if (a && b && c) { run(); }',
    'while (a || b || c) { run(); }',
    'const ok = call(a && b && c);',
    'const ok = { flag: a && b && c };',
    'const pick = () => { return a && b; };',
    'const pick = () => { return; };',
    'const pick = () => { return a; };',
    'const ok = isFoo(a) ? b && c && d : e;',
    'const check = () => { run(a && b && c); };',
  ],
});
