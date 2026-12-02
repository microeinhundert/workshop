import { Validation } from '@effect/ui';
import { Function, Option, Redacted, Schema } from 'effect';

import { checkMessage } from '#src/shared/model/check-message.ts';

/**
 * A field rule that a value passes when `schema` decodes it, and whose message is the one the failing check of the
 * schema states, or `fallback` when no check states one, as {@link checkMessage} judges it: the field shows the reason
 * its value is refused, in the words the Worker answers with.
 */
export const schemaRule = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>, fallback: string): Validation.Rule<Encoded> => {
  return Validation.Rule.fromSchema(schema, Function.flow(checkMessage(schema, fallback), Option.getOrElse(Function.constant(fallback))));
};

/**
 * The {@link schemaRule} of a secret field, whose value is redacted: it passes the values the redacted schema decodes,
 * and reads its message from the value it unwraps, since a redacted schema hides the message of the check inside it.
 */
export const redactedSchemaRule = <Type>(schema: Schema.Codec<Type, string>, fallback: string): Validation.Rule<Redacted.Redacted> => {
  return Validation.Rule.fromSchema(Schema.Redacted(schema), Function.flow(Redacted.value<string>, checkMessage(schema, fallback), Option.getOrElse(Function.constant(fallback))));
};
