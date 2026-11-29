import { noSchemaOptional } from '#src/app/lint/no-schema-optional.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/no-schema-optional', noSchemaOptional, {
  invalid: [
    {
      code: "import { Schema as S } from 'effect'; const Props = S.Struct({ priority: S.optional(Priority) });",
      errors: [
        {
          messageId: 'schemaOptional',
        },
      ],
      name: 'an aliased import',
    },
    {
      code: 'const Props = Schema.Struct({ priority: Schema.optional(Priority) });',
      errors: [
        {
          messageId: 'schemaOptional',
        },
      ],
    },
    {
      code: "import { optional } from 'effect/Schema'; const field = optional(Schema.String);",
      errors: [
        {
          messageId: 'schemaOptional',
        },
      ],
    },
  ],
  valid: ['const Props = Schema.Struct({ priority: Schema.optionalKey(Priority) });', 'const Props = Schema.Struct({ priority: Schema.OptionFromOptionalKey(Priority) });', 'const flag = Flag.optional(pullRequest);'],
});
