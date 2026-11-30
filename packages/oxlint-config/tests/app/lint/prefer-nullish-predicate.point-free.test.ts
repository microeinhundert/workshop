import { preferNullishPredicate } from '#src/app/lint/prefer-nullish-predicate.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/prefer-nullish-predicate point-free spellings and arrows', preferNullishPredicate, {
  invalid: [
    {
      code: "import { Option, pipe } from 'effect'; pipe(mark, Option.fromNullishOr, Option.isSome);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuard',
        },
      ],
      name: 'a pipe function',
    },
    {
      code: "import { Option, pipe } from 'effect'; pipe(mark, Option.fromNullOr, Option.isNone);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNull',
          },
          messageId: 'preferGuard',
        },
      ],
      name: 'a pipe function with fromNullOr and isNone',
    },
    {
      code: "import { Option, pipe } from 'effect'; pipe(mark, Option.fromUndefinedOr, Option.isSome);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotUndefined',
          },
          messageId: 'preferGuard',
        },
      ],
      name: 'a pipe function with fromUndefinedOr',
    },
    {
      code: "import { Option } from 'effect'; Option.fromNullishOr(mark).pipe(Option.isSome);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuard',
        },
      ],
      name: 'a pipe method',
    },
    {
      code: "import { Option } from 'effect'; Option.fromUndefinedOr(mark).pipe(Option.isNone);",
      errors: [
        {
          data: {
            guard: 'Predicate.isUndefined',
          },
          messageId: 'preferGuard',
        },
      ],
      name: 'a pipe method with fromUndefinedOr and isNone',
    },
    {
      code: "import { Function, Option } from 'effect'; Function.flow(Option.fromNullishOr, Option.isSome);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferBareGuard',
        },
      ],
      name: 'a flow',
    },
    {
      code: "import { flow, Option } from 'effect'; flow(Option.fromNullOr, Option.isNone);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNull',
          },
          messageId: 'preferBareGuard',
        },
      ],
      name: 'a flow of fromNullOr and isNone',
    },
    {
      code: "import { Option } from 'effect'; const present = (mark) => Option.isSome(Option.fromNullishOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferBareGuard',
        },
      ],
      name: 'an arrow function that only tests its parameter',
    },
    {
      code: "import { Option, pipe } from 'effect'; const present = (mark) => pipe(mark, Option.fromNullishOr, Option.isSome);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferBareGuard',
        },
      ],
      name: 'an arrow function that only pipes its parameter',
    },
    {
      code: "import { Option, flow } from 'effect'; flow(Option.fromNullishOr, Option.isSome, format);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuardSteps',
        },
      ],
      name: 'a longer flow',
    },
    {
      code: "import { Option, pipe } from 'effect'; pipe(mark, Option.fromNullishOr, Option.isSome, format);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuardSteps',
        },
      ],
      name: 'a longer pipe',
    },
    {
      code: "import { Option } from 'effect'; const present = (mark): boolean => Option.isSome(Option.fromNullishOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferBareGuard',
        },
      ],
      name: 'an arrow function with a declared return type',
    },
    {
      code: "import { Option } from 'effect'; const present = (mark): mark is string => Option.isSome(Option.fromNullishOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuard',
        },
      ],
      name: 'an arrow function declaring a type predicate, which the bare guard would not narrow to',
    },
    {
      code: "import { Option, pipe } from 'effect'; pipe(Option.fromNullishOr(mark), Option.isSome, format);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuardOnReceiver',
        },
      ],
      name: 'a pipe function starting from the constructor call',
    },
    {
      code: "import { Option } from 'effect'; Option.fromNullishOr(mark).pipe(Option.isSome, format);",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuardOnReceiver',
        },
      ],
      name: 'a longer pipe method',
    },
    {
      code: "import { Option } from 'effect'; const present = (mark) => { return Option.isSome(Option.fromNullishOr(mark)); };",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferBareGuard',
        },
      ],
      name: 'an arrow function with a block that only returns the test',
    },
    {
      code: "import { Option } from 'effect'; const present = async (mark) => Option.isSome(Option.fromNullishOr(mark));",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuard',
        },
      ],
      name: 'an async arrow function',
    },
    {
      code: "import { Option } from 'effect'; const present = (mark) => { log(mark); return Option.isSome(Option.fromNullishOr(mark)); };",
      errors: [
        {
          data: {
            guard: 'Predicate.isNotNullish',
          },
          messageId: 'preferGuard',
        },
      ],
      name: 'an arrow function with a block that does more',
    },
    {
      code: "import { Option } from 'effect'; const present = (mark) => Option.isSome(Option.fromNullishOr(other));",
      errors: [
        {
          messageId: 'preferGuard',
        },
      ],
      name: 'an arrow function that tests another value',
    },
  ],
  valid: [
    {
      code: "import { Option, pipe } from 'effect'; pipe(mark, Option.fromIterable, Option.isSome);",
      name: 'a pipe of another constructor',
    },
    {
      code: "import { Option, pipe } from 'effect'; pipe(mark, Option.fromNullishOr, Option.map(format), Option.isSome);",
      name: 'a pipe with a step between',
    },
    {
      code: "import { Option, flow } from 'effect'; flow(Option.isSome, Option.fromNullishOr);",
      name: 'a flow in the other order',
    },
  ],
});
