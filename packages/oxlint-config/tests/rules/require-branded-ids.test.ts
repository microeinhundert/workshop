import { ruleTester } from '#src/rule-tester.ts';
import { requireBrandedIds } from '#src/rules/require-branded-ids.ts';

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

ruleTester.run('studio/require-branded-ids', requireBrandedIds, {
  invalid: [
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
  ],
  valid: [
    'const read = (draftId: DraftId) => draftId;',
    'interface Row { readonly name: string; readonly identity: string }',
    'const Address = Schema.Struct({ draftId: DraftIdSchema, name: Schema.String });',
    'const valid = (paid: string) => paid;',
  ],
});
