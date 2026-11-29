import { requireBrandedIds } from '#src/app/lint/require-branded-ids.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of an id typed `string`.
 */
const PLAIN_TYPE = {
  messageId: 'plainIdType',
};

/**
 * The diagnostic of an id field typed by a plain text schema.
 */
const PLAIN_SCHEMA = {
  messageId: 'plainIdSchema',
};

/**
 * The diagnostic of the schema of an id or a key declared as plain text.
 */
const PLAIN_SCHEMA_CONSTANT = {
  messageId: 'plainIdSchemaConstant',
};

ruleTester.run('studio/require-branded-ids', requireBrandedIds, {
  invalid: [
    {
      code: "import { Schema as S } from 'effect'; const DraftIdSchema = S.String;",
      errors: [PLAIN_SCHEMA_CONSTANT],
      name: 'an aliased import',
    },
    {
      code: 'const read = (draftId: string) => draftId;',
      errors: [PLAIN_TYPE],
    },
    {
      code: 'interface Row { readonly id: string }',
      errors: [PLAIN_TYPE],
    },
    {
      code: 'class Store { readonly userId: string = ""; }',
      errors: [PLAIN_TYPE],
    },
    {
      code: 'const Address = Schema.Struct({ draftId: Schema.String });',
      errors: [PLAIN_SCHEMA],
    },
    {
      code: 'const ImageKeySchema = Schema.NonEmptyString;',
      errors: [PLAIN_SCHEMA_CONSTANT],
    },
    {
      code: 'const DraftIdSchema = Schema.String;',
      errors: [PLAIN_SCHEMA_CONSTANT],
    },
    {
      code: 'const read = (draftId: string | undefined) => draftId;',
      errors: [PLAIN_TYPE],
      name: 'an id typed as string or undefined',
    },
    {
      code: "interface Row { readonly 'draftId': string }",
      errors: [PLAIN_TYPE],
      name: 'an id under a string key',
    },
    {
      code: 'const Address = Schema.Struct({ draftId: Schema.optional(Schema.String) });',
      errors: [PLAIN_SCHEMA],
      name: 'an optional plain text field',
    },
    {
      code: 'const Address = Schema.Struct({ draftId: Schema.NullOr(Schema.String) });',
      errors: [PLAIN_SCHEMA],
      name: 'a nullable plain text field',
    },
    {
      code: 'const Address = Schema.Struct({ draftId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))) });',
      errors: [PLAIN_SCHEMA],
      name: 'a plain text field piped through a check without a brand',
    },
    {
      code: "const Address = Schema.Struct({ 'draftId': Schema.String });",
      errors: [PLAIN_SCHEMA],
      name: 'a plain text field under a string key',
    },
    {
      code: 'const DraftIdSchema = Schema.NonEmptyString.pipe(Schema.check(Schema.isMaxLength(64)));',
      errors: [PLAIN_SCHEMA_CONSTANT],
    },
  ],
  valid: [
    'const read = (draftId: DraftId) => draftId;',
    'interface Row { readonly name: string; readonly identity: string }',
    'const Address = Schema.Struct({ draftId: DraftIdSchema, name: Schema.String });',
    'const valid = (paid: string) => paid;',
    "const ImageKeySchema = Schema.NonEmptyString.pipe(Schema.brand('ImageKey'));",
    'const NameSchema = Schema.NonEmptyString;',
    'const read = (draftId: DraftId | undefined) => draftId;',
    'const read = (draftId: string | number) => draftId;',
    'const Address = Schema.Struct({ draftId: Schema.optional(DraftIdSchema) });',
    "const DraftIdSchema = Schema.NonEmptyString.pipe(Schema.check(Schema.isMaxLength(64)), Schema.brand('DraftId'));",
    'const DraftIdSchema = Schema.NonEmptyString.pipe(branded);',
  ],
});
