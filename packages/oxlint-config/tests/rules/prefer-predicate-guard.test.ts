import { ruleTester } from '#src/rule-tester.ts';
import { preferPredicateGuard } from '#src/rules/prefer-predicate-guard.ts';

/**
 * A rejected case and the guard its diagnostic names.
 */
const rejected = (code: string, guard: string) => {
  return {
    code,
    errors: [
      {
        data: {
          guard,
        },
        messageId: 'useGuard',
      },
    ],
  };
};

ruleTester.run('studio/prefer-predicate-guard', preferPredicateGuard, {
  invalid: [
    rejected('const a = x === null;', 'Predicate.isNull'),
    {
      code: 'const a = x === null || y === undefined;',
      errors: [
        {
          data: {
            guard: 'Predicate.isNull',
          },
          messageId: 'useGuard',
        },
        {
          data: {
            guard: 'Predicate.isUndefined',
          },
          messageId: 'useGuard',
        },
      ],
    },
    rejected('const a = x !== null;', 'Predicate.isNotNull'),
    rejected('const a = x === undefined;', 'Predicate.isUndefined'),
    rejected('const a = undefined !== x;', 'Predicate.isNotUndefined'),
    rejected('const a = x === void 0;', 'Predicate.isUndefined'),
    rejected('const a = x == null;', 'Predicate.isNullish'),
    rejected('const a = x != null;', 'Predicate.isNotNullish'),
    rejected('const a = x === null || x === undefined;', 'Predicate.isNullish'),
    rejected('const a = x !== undefined && x !== null;', 'Predicate.isNotNullish'),
    rejected("const a = typeof x === 'string';", 'Predicate.isString'),
    rejected("const a = typeof x !== 'number';", '!Predicate.isNumber'),
    rejected("const a = typeof x === 'function';", 'Predicate.isFunction'),
    rejected("const a = typeof x === 'object' && x !== null;", 'Predicate.isObjectOrArray'),
    rejected("const a = x !== null && typeof x === 'object';", 'Predicate.isObjectOrArray'),
    rejected("const a = typeof x !== 'object' || x === null;", '!Predicate.isObjectOrArray'),
    rejected("const a = 'key' in x;", 'Predicate.hasProperty(value, key)'),
    rejected('const a = x instanceof Date;', 'Predicate.isDate'),
    rejected('const a = x instanceof Error;', 'Predicate.isError'),
    rejected('const a = x instanceof Map;', 'Predicate.isMap'),
    rejected('const a = x instanceof Promise;', 'Predicate.isPromise'),
  ],
  valid: [
    'const a = x === 1;',
    "const a = typeof x === 'undefined';",
    "const a = typeof x === 'object';",
    'const a = x instanceof TypeError;',
    'const a = x instanceof Custom;',
    'const a = x === y;',
    'const undefined = 1;\nconst a = x === undefined;',
    'const a = Predicate.isNull(x);',
    'for (const key in x) { use(key); }',
    'const a = key in x;',
  ],
});
