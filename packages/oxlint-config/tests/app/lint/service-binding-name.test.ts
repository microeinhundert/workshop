import { serviceBindingName } from '#src/app/lint/service-binding-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/service-binding-name', serviceBindingName, {
  invalid: [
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
      code: 'const run = Effect.gen(function* () { const app = yield* StudioService; });',
      errors: [
        {
          data: {
            expected: 'studio',
            tag: 'StudioService',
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
  ],
  valid: [
    'const run = Effect.gen(function* () { const sqlClient = yield* SqlClient; });',
    'const run = Effect.gen(function* () { const studio = yield* StudioService; });',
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
