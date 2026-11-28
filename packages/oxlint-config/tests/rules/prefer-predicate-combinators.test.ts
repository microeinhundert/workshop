import { ruleTester } from '#src/rule-tester.ts';
import { preferPredicateCombinators } from '#src/rules/prefer-predicate-combinators.ts';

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

ruleTester.run('studio/prefer-predicate-combinators', preferPredicateCombinators, {
  invalid: [
    rejected('const kept = values.filter((value) => !isFoo(value));', 'negate'),
    rejected('const kept = values.filter((value) => { return !Predicate.isString(value); });', 'negate'),
    rejected('const kept = values.filter((value) => isFoo(value) && isBar(value));', 'combine'),
    rejected('const kept = values.filter((value) => isFoo(value) || isBar(value) || isBaz(value));', 'combine'),
    rejected('const kept = values.filter((value) => isFoo(value.name) && isBar(value.id));', 'field'),
    rejected('const kept = values.filter((value) => isObject(value) && isString(value.name));', 'combine'),
    rejected('const kept = values.filter((value) => isFoo(value.name) || isBar(value));', 'combine'),
    rejected("import { Predicate } from 'effect';\nconst both = Predicate.every([isFoo, isBar]);", 'list'),
    rejected("import { Predicate } from 'effect';\nconst either = Predicate.some([isFoo, isBar]);", 'list'),
    rejected("import * as P from 'effect/Predicate';\nconst both = P.every([isFoo, isBar]);", 'list'),
  ],
  valid: [
    'const kept = values.filter((value) => !value.done);',
    'const kept = values.filter((value) => !parse(value));',
    'const kept = values.filter((value) => isFoo(value) && value.ready);',
    'const kept = values.filter((value) => isFoo(value.name) || isBar(value.id));',
    'const kept = values.filter((value) => isFoo(value.name) && isBar(value.name));',
    'const kept = values.filter((value) => isFoo(value, other) && isBar(value));',
    'const kept = values.filter((value, index) => !isFoo(value));',
    'const kept = values.filter((value): value is Foo => !isFoo(value));',
    'const kept = values.filter((value) => !isFoo(value.name));',
    "import { Predicate } from 'effect';\nconst both = Predicate.every(checks);",
    "import { Predicate, pipe } from 'effect';\nconst both = pipe(isFoo, Predicate.and(isBar));",
    'const both = Predicate.every([isFoo, isBar]);',
  ],
});
