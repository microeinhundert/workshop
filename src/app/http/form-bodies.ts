import { Effect, Schema } from 'effect';

import { ComposePollBulk } from '@/app/mcp/tool-definitions';
import { ValidationError } from '@/shared/model/domain-errors';

/**
 * The BFL API key a user connects with, sent as JSON to `POST /api/connect` or by the connection page's form.
 */
export const ConnectionRequestSchema = Schema.Struct({ key: Schema.String });

/**
 * The connection page's form.
 */
export const ConnectionForm = Schema.fromFormData(ConnectionRequestSchema);

/**
 * The group page's refresh form: the member cursor to poll from, bounded like the `compose_poll_bulk` tool input.
 */
export const PollGroupForm = Schema.fromFormData(Schema.toCodecStringTree(Schema.Struct({ poll_cursor: ComposePollBulk.parametersSchema.fields.poll_cursor })));

/**
 * A deletion form, which may name the group page to return to.
 */
export const DeletionForm = Schema.fromFormData(Schema.Struct({ returnTo: Schema.optionalKey(Schema.String) }));

/**
 * Decodes a submitted form through its schema, reporting any mismatch as one validation error.
 */
export const decodeForm = <Form>(schema: Schema.Codec<Form, FormData>, form: FormData) => {
  return Schema.decodeEffect(schema)(form).pipe(
    Effect.mapError(() => {
      return ValidationError.make({ message: 'Invalid Studio form' });
    }),
  );
};
