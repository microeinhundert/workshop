import { preferNullishPredicate } from '#src/app/lint/prefer-nullish-predicate.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/prefer-nullish-predicate', preferNullishPredicate, {
  invalid: [
    {
      code: "import { Option } from 'effect'; Option.isSome(Option.fromNullishOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuard',
        },
      ],
    },
    {
      code: "import { Option } from 'effect'; Option.isNone(Option.fromNullishOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isNullish',
          },
          messageId: 'preferGuard',
        },
      ],
    },
    {
      code: "import { Option } from 'effect'; Option.isSome(Option.fromNullOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNull',
          },
          messageId: 'preferGuard',
        },
      ],
    },
    {
      code: "import { Option } from 'effect'; Option.isNone(Option.fromNullOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isNull',
          },
          messageId: 'preferGuard',
        },
      ],
    },
    {
      code: "import { Option } from 'effect'; Option.isSome(Option.fromUndefinedOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotUndefined',
          },
          messageId: 'preferGuard',
        },
      ],
    },
    {
      code: "import { Option } from 'effect'; Option.isNone(Option.fromUndefinedOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isUndefined',
          },
          messageId: 'preferGuard',
        },
      ],
    },
    {
      code: "import { Option as Maybe } from 'effect'; Maybe.isSome(Maybe.fromNullishOr(mark));",
      errors: [
        {
          messageId: 'preferGuard',
        },
      ],
      name: 'an aliased import',
    },
    {
      code: 'Option.isSome(Option.fromNullishOr(mark));',
      errors: [
        {
          messageId: 'preferGuard',
        },
      ],
      name: 'the globals of a snippet',
    },
    {
      code: "import { Option } from 'effect'; const { isSome } = Option; isSome(Option.fromNullishOr(mark));",
      errors: [
        {
          messageId: 'preferGuard',
        },
      ],
      name: 'a destructured test',
    },
    {
      code: "import { isSome, fromNullishOr } from 'effect/Option'; isSome(fromNullishOr(mark));",
      errors: [
        {
          messageId: 'preferGuard',
        },
      ],
      name: 'a named subpath import',
    },
    {
      code: "import { Option } from 'effect'; const present = (mark): unknown => Option.isSome(Option.fromNullishOr(mark));",
      errors: [
        {
          messageId: 'preferGuard',
        },
      ],
      name: 'an arrow function declaring a return type other than boolean, which keeps its call',
    },
  ],
  valid: [
    {
      code: "import { Option } from 'effect'; Option.isSome(Option.fromIterable(items));",
      name: 'another constructor',
    },
    {
      code: "import { Option } from 'effect'; Option.isSome(found);",
      name: 'an Option that is no construction',
    },
    {
      code: "import { Option } from 'effect'; Option.map(Option.fromNullishOr(mark), format);",
      name: 'another function of Option',
    },
    {
      code: "import { Option } from 'effect'; Option.isSome(Option.fromNullishOr(mark, other));",
      name: 'a construction with more arguments',
    },
    {
      code: "import { Predicate } from 'effect'; Predicate.isNotNullish(mark);",
    },
    {
      code: "import { Option } from 'other'; Option.isSome(Option.fromNullishOr(mark));",
      name: 'an Option of another package',
    },
  ],
});
