import { Schema, SchemaGetter } from 'effect';

/**
 * The underlying cause of a failure, kept for server diagnostics only: it is never encoded, so the message of a
 * foreign error a failure wraps cannot reach a client over RPC or MCP, and a decoded failure carries none.
 */
const ServerOnlyCause = Schema.optionalKey(Schema.Never).pipe(
  Schema.decodeTo(Schema.optionalKey(Schema.Unknown), {
    decode: SchemaGetter.omit(),
    encode: SchemaGetter.omit(),
  }),
);

/**
 * Fields every Studio failure carries: a message fit for the user and, optionally, the underlying cause.
 */
export const FAILURE_FIELDS = {
  cause: ServerOnlyCause,
  message: Schema.String,
};
