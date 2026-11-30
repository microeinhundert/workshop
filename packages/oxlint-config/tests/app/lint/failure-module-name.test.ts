import { failureModuleName } from '#src/app/lint/failure-module-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A module that declares one failure.
 */
const ONE = "import { Schema } from 'effect';\nexport class BflKeyRejected extends Schema.TaggedError<BflKeyRejected>()('BflKeyRejected', {}) {}\n";

/**
 * A module that declares two failures.
 */
const TWO = "import { Schema } from 'effect';\nexport class BflKeyRejected extends Schema.TaggedError<BflKeyRejected>()('BflKeyRejected', {}) {}\nexport class BflTimedOut extends Schema.TaggedError<BflTimedOut>()('BflTimedOut', {}) {}\n";

ruleTester.run('studio/failure-module-name', failureModuleName, {
  invalid: [
    {
      code: TWO,
      errors: [
        {
          messageId: 'failureModuleName',
        },
      ],
      filename: 'src/shared/model/bfl-errors.ts',
    },
    {
      code: ONE,
      errors: [
        {
          messageId: 'failureModuleName',
        },
      ],
      filename: 'src/shared/model/bfl-errors.ts',
      name: 'one failure in an errors module',
    },
    {
      code: TWO,
      errors: [
        {
          messageId: 'failureModuleName',
        },
      ],
      filename: 'src/shared/model/bfl.ts',
      name: 'several failures in a module of another name',
    },
    {
      code: `import { Schema as S } from 'effect';\nclass A extends S.TaggedError<A>()('A', {}) {}\nclass B extends S.TaggedError<B>()('B', {}) {}`,
      errors: [
        {
          messageId: 'failureModuleName',
        },
      ],
      filename: 'src/shared/model/pair.ts',
      name: 'an aliased import',
    },
    {
      code: "import { Data } from 'effect';\nclass A extends Data.TaggedError('A')<{}> {}\nclass B extends Data.TaggedError('B')<{}> {}",
      errors: [
        {
          messageId: 'failureModuleName',
        },
      ],
      filename: 'src/shared/model/pair.ts',
      name: 'Data.TaggedError classes',
    },
    {
      code: "import { Data } from 'effect';\nclass A extends Data.Error<{}> {}\nclass B extends Data.Error<{}> {}",
      errors: [
        {
          messageId: 'failureModuleName',
        },
      ],
      filename: 'src/shared/model/pair.ts',
      name: 'Data.Error classes',
    },
    {
      code: "import { Schema } from 'effect';\nclass A extends Schema.Error<A>()('A', {}) {}\nclass B extends Schema.Error<B>()('B', {}) {}",
      errors: [
        {
          messageId: 'failureModuleName',
        },
      ],
      filename: 'src/shared/model/pair.ts',
      name: 'Schema.Error classes',
    },
    {
      code: ONE,
      errors: [
        {
          messageId: 'failureModuleName',
        },
      ],
      filename: 'src/shared/model/tool-failed.ts',
      name: 'one failure in a module named for it',
    },
    {
      code: ONE,
      errors: [
        {
          messageId: 'failureModuleName',
        },
      ],
      filename: 'src/shared/lib/tool-run.ts',
      name: 'one failure beside the code that raises it',
    },
  ],
  valid: [
    {
      code: TWO,
      filename: 'src/shared/model/bfl-failures.ts',
    },
    {
      code: ONE,
      filename: 'src/shared/model/tool-failures.ts',
      name: 'one failure in a failures module',
    },
    {
      code: 'export class Kind {}\nexport class Other {}',
      filename: 'src/shared/model/kinds.ts',
      name: 'classes that are no failures',
    },
  ],
});
