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
      code: 'const ok = a && b === c && d;',
      errors: [
        {
          message:
            'This boolean expression has three or more operands. The rule counts operands, not line length, so splitting the expression over lines (or the formatter joining it) changes nothing. Every leaf of the `&&`/`||`/`!` tree counts as one operand, a comparison (`a === b`) or a call included, and the limit is three. Name each check as a small `Predicate.Predicate<A>` and join them with `pipe(first, Predicate.and(second), Predicate.and(third))` or `Predicate.or` from `effect`. For a short guard that returns, the cheapest shape is an early-return `if` per check, or `Boolean.some([first, second, third])` from `effect` for checks joined by `||` (`Boolean.every([…])` for `&&`) when each check is a `boolean` value (they take an `Iterable<boolean>`, so a string, number or object operand fails the type check, and they evaluate every one).',
        },
      ],
      name: 'a comparison counts as one operand, and the message states the counting and the limit',
    },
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
    {
      code: 'const ok = a && b === c;',
      name: 'a comparison is one operand, so a guard of two stays',
    },
    'const check = () => { const { ready } = a || b; return ready && c; };',
    'export const both = a && b; export const check = () => both && c;',
    'if (x) { const both = a && b; const f = () => both && c; }',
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
