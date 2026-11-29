import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans `Schema.optional`, whose Type admits an explicit `undefined`; an optional field is an absent key, which
 * `Schema.optionalKey` describes. A foreign shape the Studio only reads (response headers) is exempt in the lint
 * configuration of the package that reads it.
 */
export const noSchemaOptional = bannedMembersRule({
  description: 'Disallow Schema.optional; write an optional field with Schema.optionalKey, or Schema.OptionFromOptionalKey for an Option.',
  members: ['Schema.optional'],
  message: 'An optional field is an absent key, never an explicit `undefined`. Use `Schema.optionalKey` (or `Schema.OptionFromOptionalKey` for an `Option`); a foreign shape that Studio only reads is exempt in the lint configuration, with its reason.',
  messageId: 'schemaOptional',
});
