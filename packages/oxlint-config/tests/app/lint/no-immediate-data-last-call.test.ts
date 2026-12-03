import { noImmediateDataLastCall } from '#src/app/lint/no-immediate-data-last-call.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('house/no-immediate-data-last-call', noImmediateDataLastCall, {
  invalid: [
    {
      code: "import { Equivalence, Option } from 'effect';\nconst same = Option.containsWith(Equivalence.strictEqual<string>())('a')(maybe);",
      errors: [
        {
          messageId: 'configured',
        },
      ],
      name: 'a configured dual applied to its configuration, a value and then its data',
    },
    {
      code: "import { String } from 'effect';\nconst ts = String.endsWith('.ts')(file);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { String } from 'effect';\nconst tail = String.slice(2)(file);",
      errors: [
        {
          messageId: 'pipe',
        },
      ],
    },
    {
      code: "import * as Str from 'effect/String';\nconst ts = Str.startsWith('a')(file);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import * as effect from 'effect';\nconst ts = effect.String.includes('a')(file);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { endsWith } from 'effect/String';\nconst ts = endsWith('.ts')(file);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { String as Str } from 'effect';\nconst ts = Str.padStart(3, '0')(file);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { String } from 'effect';\nconst found = String.match(/a/u)(file);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { String } from 'effect';\nconst at = String.indexOf('a')(file);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { String } from 'effect';\nconst again = String.repeat(2)(file);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { String } from 'effect';\nconst parts = String.split('/')(file);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { Predicate } from 'effect';\nconst tagged = Predicate.isTagged('Tag')(value);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { Order, String } from 'effect';\nconst cmp = Order.Array(String.Order)(a, b);",
      errors: [
        {
          messageId: 'hoist',
        },
      ],
    },
    {
      code: "import { Equivalence, String } from 'effect';\nconst same = Equivalence.Tuple([String.Equivalence])(a, b);",
      errors: [
        {
          messageId: 'hoist',
        },
      ],
    },
    {
      code: "import { Option } from 'effect';\nconst value = Option.getOrElse(() => 1)(maybe);",
      errors: [
        {
          messageId: 'dataFirst',
        },
      ],
    },
    {
      code: "import { Array, String } from 'effect';\nconst same = Array.makeEquivalence(String.Equivalence)(a, b);",
      errors: [
        {
          messageId: 'hoist',
        },
      ],
    },
  ],
  valid: [
    {
      code: "import { Order } from 'effect';\nconst lowest = Order.min(Order.Number)(first, second);",
      name: 'a configured dual of the Order module called with its data',
    },
    {
      code: "import { Equivalence, Option } from 'effect';\nconst same = Option.containsWith(Equivalence.strictEqual<string>())(maybe, 'a');",
      name: 'a configured dual called with its data',
    },
    {
      code: "import { Equivalence, Option, pipe } from 'effect';\nconst same = pipe(maybe, Option.containsWith(Equivalence.strictEqual<string>())('a'));",
      name: 'a configured dual called with its data in a pipe',
    },
    "import { Option } from 'effect';\nconst next = Option.getOrElse(scripted, () => usual)(...parameters);",
    "import { Option } from 'effect';\nconst next = Option.map(scripted, (f) => f)(value);",
    "import { String } from 'effect';\nconst parts = String.split(value, '/')(index);",
    "import { pipe, String } from 'effect';\nconst ts = pipe(file, String.endsWith('.ts'));",
    "import { Array, String } from 'effect';\nconst ts = Array.filter(files, String.endsWith('.ts'));",
    "import { pipe, String } from 'effect';\nconst clean = pipe(value, String.trim);",
    "import { String } from 'effect';\nconst isTs = String.endsWith('.ts');",
    "import { String } from 'effect';\nconst ts = file.endsWith('.ts');",
    "import { Predicate } from 'effect';\nconst tagged = Predicate.isTagged(value, 'Tag');",
    "import { Effect } from 'effect';\nconst run = Effect.fn('name')(function* () {});",
    "import { Match } from 'effect';\nconst m = Match.discriminatorsExhaustive('type')({ a: () => 1 })(value);",
    "import { Context } from 'effect';\nclass A extends Context.Service<A>()('A') {}",
    "import { Schema } from 'effect';\nclass A extends Schema.Class<A>('A')({ a: Schema.String }) {}",
    "const ts = String.endsWith('.ts')(file);",
    "import { String } from 'other';\nconst ts = String.endsWith('.ts')(file);",
  ],
});
