import { Schema } from 'effect';

/**
 * The BFL API key a user connects with, also posted by the connection page's form.
 */
export const ConnectionRequestSchema = Schema.Struct({
  key: Schema.String,
});

/**
 * The connection page's form, which posts a {@link ConnectionRequestSchema}.
 */
export const ConnectionFormSchema = Schema.fromFormData(ConnectionRequestSchema);
