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
    {
      code: 'const check = () => { const both = a && b; return both && c; };',
      errors: [ERROR],
    },
    {
      code: 'const check = () => { const ready = a || b; return ready && c; };',
      errors: [ERROR],
    },
    {
      code: 'export const check = () => { const both = a && b; return both && c; };',
      errors: [ERROR],
    },
    {
      code: 'const check = () => { const either = a || b; const ok = c && either; return ok; };',
      errors: [ERROR],
    },
    {
      code: 'const check = () => { const both = a && b; const other = c && d; return both || other; };',
      errors: [ERROR],
    },
  ],
  valid: [
    'const check = () => { const { ready } = a || b; return ready && c; };',
    'export const both = a && b; export const check = () => both && c;',
    'export const check = () => { const { ready } = a || b; return ready; };',
    'const check = () => { const both = a && b; return both; };',
    'const check = () => { const named = compute(); return named && a; };',
    'const both = a && b; const check = () => both && c;',
    'const check = (both) => both && c;',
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
