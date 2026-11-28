import { ruleTester } from '#src/rule-tester.ts';
import { noPredicateList } from '#src/rules/no-predicate-list.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'noPredicateList',
};

ruleTester.run('studio/no-predicate-list', noPredicateList, {
  invalid: [
    {
      code: "import { Predicate } from 'effect';\nconst ok = Predicate.every([isA, isB]);",
      errors: [ERROR],
    },
    {
      code: "import { Predicate } from 'effect';\nconst ok = Predicate.some([isA, isB]);",
      errors: [ERROR],
    },
    {
      code: "import * as P from 'effect/Predicate';\nconst ok = P.every([isA, isB]);",
      errors: [ERROR],
    },
  ],
  valid: [
    "import { Predicate } from 'effect';\nconst ok = Predicate.every(checks);",
    "import { Predicate, pipe } from 'effect';\nconst ok = pipe(isA, Predicate.and(isB));",
    "import { Predicate } from 'effect';\nconst ok = Predicate.or(isA, isB);",
    'const ok = Predicate.every([isA, isB]);',
    "import { Array } from 'effect';\nconst ok = Array.every([1], isA);",
  ],
});
