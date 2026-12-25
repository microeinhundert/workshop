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

/**
 * A rejected search of an array literal that is fixed.
 */
const fixedSearch = (code: string, output: string) => {
  return {
    code,
    errors: [
      {
        messageId: 'booleanArray',
      },
    ],
    output,
  };
};

ruleTester.run('house/prefer-predicate-callback', preferPredicateCallback, {
  invalid: [
    rejected("import { Array, Boolean } from 'effect';\nconst set = Array.filter(names, Boolean.Boolean);", 'booleanCallback'),
    rejected('const set = names.filter(globalThis.Boolean);', 'booleanCallback'),
    fixedSearch("import { Array, Boolean, Predicate } from 'effect';\nconst found = Array.some([a > 1, !b, true], Predicate.isTruthy);", "import { Array, Boolean, Predicate } from 'effect';\nconst found = Boolean.some([a > 1, !b, true]);"),
    fixedSearch("import { Array, Boolean, Predicate } from 'effect';\nconst all = Array.every([a === 1, b > 0 && !c], Predicate.isTruthy);", "import { Array, Boolean, Predicate } from 'effect';\nconst all = Boolean.every([a === 1, b > 0 && !c]);"),
    fixedSearch(
      "import { Array, Boolean as Bool, Predicate } from 'effect';\nconst found = Array.some([a === b, Predicate.isString(c), Option.isSome(d)], Predicate.isTruthy);",
      "import { Array, Boolean as Bool, Predicate } from 'effect';\nconst found = Bool.some([a === b, Predicate.isString(c), Option.isSome(d)]);",
    ),
    {
      code: "import { Array, Boolean, Predicate } from 'effect';\nconst found = Array.some([count, name], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, Predicate } from 'effect';\nconst found = Array.every([a === 1, ...rest], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Predicate } from 'effect';\nconst found = Array.some([a === 1, b === 2], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'booleanArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, Predicate, Schema } from 'effect';\nconst found = Array.some([Schema.is(A), x === y], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, Predicate } from 'effect';\nconst found = Array.some([total, label], Predicate.isTruthy);",
      errors: [
        {
          message:
            'This array holds values that are not booleans as written, which `Boolean.some([…])` from `effect` does not take. Make each element a boolean as written (`count > 0`, `Option.isSome(found)`) and call `Boolean.some`, or search the values themselves with `Array.some(values, predicate)` and a predicate that tests the value (`Predicate.isNotUndefined`) rather than `Predicate.isTruthy`.',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, DateTime, Predicate } from 'effect';\nconst found = Array.some([DateTime.isFuture(due), a === 1], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, Effect, Predicate } from 'effect';\nconst found = Array.some([Effect.isSuccess(result), a === 1], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, Predicate, SchemaAST } from 'effect';\nconst found = Array.some([SchemaAST.isPattern(pattern), a === 1], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, Order, Predicate } from 'effect';\nconst found = Array.some([Order.isBetween(Order.Number)(x), a === 1], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, Predicate, Schema as S } from 'effect';\nconst found = Array.some([S.isGreaterThan(5), a === 1], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, Predicate, Record } from 'effect';\nconst found = Array.some([Record.isSubrecord(that), a === 1], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    {
      code: "import { Array, Boolean, Predicate } from 'effect';\nconst found = Array.some([tracker.issue(ticket), a === 1], Predicate.isTruthy);",
      errors: [
        {
          messageId: 'mixedArray',
        },
      ],
      output: null,
    },
    rejected('const kept = values.filter(Boolean);', 'booleanCallback'),
    rejected('const kept = Array.filter(values, Boolean);', 'booleanCallback'),
    rejected('const kept = values.filter((value) => isFoo(value));', 'wrappedGuard'),
    rejected('const kept = values.filter((value) => { return Predicate.isString(value); });', 'wrappedGuard'),
    rejected('const kept = values.filter((value) => Option.isSome(value));', 'wrappedGuard'),
    rejected('const kept = values.filter((value) => hasName(value));', 'wrappedGuard'),
  ],
  valid: [
    "import { Array, Predicate } from 'effect';\nconst found = Array.some(values, Predicate.isTruthy);",
    "import { Array, Predicate } from 'effect';\nconst found = Array.some([a, b], Predicate.isString);",
    "import { Array } from 'other';\nimport { Predicate } from 'effect';\nconst found = Array.some([a, b], Predicate.isTruthy);",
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
