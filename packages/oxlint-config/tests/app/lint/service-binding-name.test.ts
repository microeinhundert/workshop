import { serviceBindingName } from '#src/app/lint/service-binding-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('house/service-binding-name', serviceBindingName, {
  invalid: [
    {
      code: "import { Pool } from './pool.ts'; const run = Pool.use((item) => { return item.read(); });",
      errors: [
        {
          data: {
            expected: 'pool',
            tag: 'Pool',
          },
          messageId: 'serviceBindingName',
        },
      ],
      name: 'a Pool that is not Effect Pool',
    },
    {
      code: 'const run = Effect.gen(function* () { const sql = yield* SqlClient; });',
      errors: [
        {
          data: {
            expected: 'sqlClient',
            tag: 'SqlClient',
          },
          messageId: 'serviceBindingName',
        },
      ],
    },
    {
      code: 'const run = Effect.gen(function* () { const app = yield* LibraryService; });',
      errors: [
        {
          data: {
            expected: 'library',
            tag: 'LibraryService',
          },
          messageId: 'serviceBindingName',
        },
      ],
      name: 'a tag with the Service suffix',
    },
    {
      code: 'const run = Effect.gen(function* () { const files = yield* FileSystem.FileSystem; });',
      errors: [
        {
          data: {
            expected: 'fileSystem',
            tag: 'FileSystem',
          },
          messageId: 'serviceBindingName',
        },
      ],
      name: 'a namespaced tag',
    },
    {
      code: 'const run = Effect.gen(function* () { const previews = yield* PreviewService; });',
      errors: [
        {
          data: {
            expected: 'preview',
            tag: 'PreviewService',
          },
          messageId: 'serviceBindingName',
        },
      ],
      name: 'a plural binding',
    },
    {
      code: 'const run = Ledgers.use((ledger) => { return ledger.read(); });',
      errors: [
        {
          data: {
            expected: 'ledgers',
            tag: 'Ledgers',
          },
          messageId: 'serviceBindingName',
        },
      ],
      name: 'the parameter of a use callback',
    },
    {
      code: 'const run = Ledgers.useSync(function (service) { return service.size; });',
      errors: [
        {
          data: {
            expected: 'ledgers',
            tag: 'Ledgers',
          },
          messageId: 'serviceBindingName',
        },
      ],
      name: 'the parameter of a useSync function',
    },
    {
      code: 'const run = Harness.Harness.use((client) => { return client.open(); });',
      errors: [
        {
          data: {
            expected: 'harness',
            tag: 'Harness',
          },
          messageId: 'serviceBindingName',
        },
      ],
      name: 'the parameter of a use callback of a namespaced tag',
    },
  ],
  valid: [
    {
      code: "import { Pool } from 'effect';\nconst run = Pool.use((item) => { return item.read(); });",
      name: 'the callback of the data-last Effect Pool.use',
    },
    {
      code: "import { Pool } from 'effect';\nconst run = Pool.use(pool, (item) => { return item.read(); });",
      name: 'the callback of the data-first Effect Pool.use',
    },
    'const run = Ledgers.use((ledgers) => { return ledgers.read(); });',
    'const run = Ledgers.use(read);',
    'const run = Ledgers.use(({ read }) => { return read(); });',
    'const run = ledgers.use((value) => { return value; });',
    'const run = Effect.gen(function* () { const sqlClient = yield* SqlClient; });',
    'const run = Effect.gen(function* () { const library = yield* LibraryService; });',
    'const run = Effect.gen(function* () { const fileSystem = yield* FileSystem.FileSystem; });',
    {
      code: 'const run = Effect.gen(function* () { const service = yield* Service; });',
      name: 'a tag that is only the suffix',
    },
    {
      code: 'const run = Effect.gen(function* () { const value = yield* Config.String; });',
      name: 'a member of another namespace',
    },
    {
      code: 'const run = Effect.gen(function* () { const now = yield* DateTime.now; });',
      name: 'an effect value',
    },
    {
      code: 'const run = Effect.gen(function* () { const steps = yield* STEPS; });',
      name: 'a constant',
    },
    {
      code: 'const run = Effect.gen(function* () { const { sql } = yield* SqlClient; });',
      name: 'a destructured service',
    },
    {
      code: 'const run = Effect.gen(function* () { const rows = yield* Effect.succeed(Drafts); });',
      name: 'a call',
    },
  ],
});
