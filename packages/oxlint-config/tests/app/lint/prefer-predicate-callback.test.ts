import { preferPredicateCallback } from '#src/app/lint/prefer-predicate-callback.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rejected case that reports one diagnostic.
 */
const rejected = (code: string, messageId: string) => {
  return {
    code,
    errors: [
      {
        messageId,
      },
    ],
  };
};

ruleTester.run('studio/prefer-predicate-callback', preferPredicateCallback, {
  invalid: [
    rejected('const kept = values.filter(Boolean);', 'booleanCallback'),
    rejected('const kept = Array.filter(values, Boolean);', 'booleanCallback'),
    rejected('const kept = values.filter((value) => isFoo(value));', 'wrappedGuard'),
    rejected('const kept = values.filter((value) => { return Predicate.isString(value); });', 'wrappedGuard'),
    rejected('const kept = values.filter((value) => Option.isSome(value));', 'wrappedGuard'),
    rejected('const kept = values.filter((value) => hasName(value));', 'wrappedGuard'),
  ],
  valid: [
    'const flag = Boolean(value);',
    'const kept = values.filter(Predicate.isTruthy);',
    'const Boolean = String;\nconst kept = values.map(Boolean);',
    'const kept = values.filter((value) => isFoo(value.name));',
    'const kept = values.filter((value) => isFoo(value, other));',
    'const kept = values.filter((value, index) => isFoo(value));',
    'const kept = values.filter((value): value is Foo => isFoo(value));',
    'const kept = values.filter((value) => parse(value));',
    'const kept = values.filter((value) => value.isFoo(value));',
    'const kept = values.filter((value) => { log(value); return isFoo(value); });',
    'const kept = values.filter(async (value) => isFoo(value));',
  ],
});
