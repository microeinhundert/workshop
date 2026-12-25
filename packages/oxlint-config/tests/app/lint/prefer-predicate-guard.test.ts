import { assert, describe, it } from '@effect/vitest';

import { preferPredicateGuard } from '#src/app/lint/prefer-predicate-guard.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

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

ruleTester.run('house/prefer-predicate-guard', preferPredicateGuard, {
  invalid: [
    rejected('const a = x === null;', 'Predicate.isNull(value)'),
    {
      code: 'const a = x === null || y === undefined;',
      errors: [
        {
          data: {
            guard: 'Predicate.isNull(value)',
          },
          messageId: 'useGuard',
        },
        {
          data: {
            guard: 'Predicate.isUndefined(value)',
          },
          messageId: 'useGuard',
        },
      ],
    },
    rejected('const a = x !== null;', 'Predicate.isNotNull(value)'),
    rejected('const a = x === undefined;', 'Predicate.isUndefined(value)'),
    rejected('const a = undefined !== x;', 'Predicate.isNotUndefined(value)'),
    rejected('const a = x === void 0;', 'Predicate.isUndefined(value)'),
    rejected('const a = x == null;', 'Predicate.isNullish(value)'),
    rejected('const a = x != null;', 'Predicate.isNotNullish(value)'),
    rejected('const a = x === null || x === undefined;', 'Predicate.isNullish(value)'),
    rejected('const a = x !== undefined && x !== null;', 'Predicate.isNotNullish(value)'),
    rejected("const x = 1;\nconst a = typeof x === 'string';", 'Predicate.isString(value)'),
    rejected("const x = 1;\nconst a = typeof x !== 'number';", '!Predicate.isNumber(value)'),
    rejected("const x = 1;\nconst a = typeof x === 'function';", 'Predicate.isFunction(value)'),
    rejected("const x = 1;\nconst a = typeof x === 'object' && x !== null;", 'Predicate.isObjectOrArray(value)'),
    rejected("const a = x !== null && typeof x === 'object';", 'Predicate.isObjectOrArray(value)'),
    rejected("const x = 1;\nconst a = typeof x !== 'object' || x === null;", '!Predicate.isObjectOrArray(value)'),
    rejected("const a = 'key' in x;", "Predicate.hasProperty(value, 'key')"),
    rejected("const process = {};\nconst b = typeof process === 'string';", 'Predicate.isString(value)'),
    rejected('const a = x instanceof Date;', 'Predicate.isDate(value)'),
    {
      code: 'const a = x instanceof Error;',
      errors: [
        {
          message:
            'Ask a thrown value for its error with `thrownError(value)` of `@microeinhundert/effect-kit`, which never throws and gives the name and message. `Predicate.isError(value)` of `effect` stands for this check in a test and in a module exempt from `house/no-predicate-is-error`, which reports it in any other source.',
        },
      ],
      name: 'an error, whose guard another rule reports in source',
    },
    rejected('const a = x instanceof Map;', 'Predicate.isMap(value)'),
    rejected("import { RegExp } from 'effect'; const a = x instanceof RegExp.RegExp;", 'Predicate.isRegExp(value)'),
  ],
  valid: [
    'const a = x === 1;',
    "const a = typeof x === 'undefined';",
    "const a = typeof x === 'object';",
    'const a = x instanceof TypeError;',
    'const a = x instanceof Promise;',
    "const a = typeof process !== 'undefined' && typeof process === 'object';",
    "const a = typeof Bun === 'object';",
    "const a = typeof Bun === 'string';",
    'const a = x instanceof Custom;',
    'const a = x === y;',
    'const undefined = 1;\nconst a = x === undefined;',
    'const a = Predicate.isNull(x);',
    'for (const key in x) { use(key); }',
    'const a = key in x;',
  ],
});

describe('house/prefer-predicate-guard message', () => {
  it('names Predicate.hasProperty for a key check', () => {
    assert.include(messageOf(preferPredicateGuard, 'useGuard'), "`Predicate.hasProperty(value, 'key')`");
  });
});
