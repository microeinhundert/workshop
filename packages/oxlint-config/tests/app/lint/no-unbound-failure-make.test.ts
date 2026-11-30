import { noUnboundFailureMake } from '#src/app/lint/no-unbound-failure-make.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A module that declares a failure class and uses its `make` as given.
 */
const DECLARED = "import { Schema } from 'effect';\nclass LicenceUnknown extends Schema.TaggedError<LicenceUnknown>()('LicenceUnknown', {}) {}\n";

ruleTester.run('studio/no-unbound-failure-make', noUnboundFailureMake, {
  invalid: [
    {
      code: `${DECLARED}const fail = Option.match(option, { onNone: LicenceUnknown.make, onSome: Function.identity });`,
      errors: [
        {
          messageId: 'unboundFailureMake',
        },
      ],
      filename: 'src/shared/model/licence.ts',
      name: 'a class declared in the module, passed as a callback value',
    },
    {
      code: "import { LicenceUnknown } from '#src/shared/model/licence-failures.ts';\nconst result = Result.fromOption(option, LicenceUnknown.make);",
      errors: [
        {
          messageId: 'unboundFailureMake',
        },
      ],
      filename: 'src/shared/model/licence.ts',
      name: 'a class imported from a failures module, passed as an argument',
    },
    {
      code: `${DECLARED}const make = LicenceUnknown.make;`,
      errors: [
        {
          messageId: 'unboundFailureMake',
        },
      ],
      filename: 'src/shared/model/licence.ts',
      name: 'a class whose make is bound to a name',
    },
  ],
  valid: [
    {
      code: `${DECLARED}const fail = Option.match(option, { onNone: () => LicenceUnknown.make({}), onSome: Function.identity });`,
      filename: 'src/shared/model/licence.ts',
      name: 'a call of make inside a callback',
    },
    {
      code: `${DECLARED}const name = LicenceUnknown.make.name;`,
      filename: 'src/shared/model/licence.ts',
      name: 'a member of make',
    },
    {
      code: "import { Duration } from 'effect';\nconst durations = Array.map(values, Duration.make);",
      filename: 'src/shared/model/licence.ts',
      name: 'the make of a module that is no failure class',
    },
    {
      code: "import { Thing } from '#src/shared/model/thing.ts';\nconst things = Array.map(values, Thing.make);",
      filename: 'src/shared/model/licence.ts',
      name: 'the make of a class that is no failure',
    },
  ],
});
