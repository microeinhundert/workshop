import { Schema, SchemaGetter } from 'effect';

/**
 * The underlying cause of a failure, kept for diagnostics only: it is never encoded, so the message of a foreign error
 * a failure wraps cannot reach a client over RPC or MCP, and a decoded failure carries none. The Site's
 * `FAILURE_FIELDS`, the finder's failures and the failures of `@microeinhundert/studio-ui` share this one codec.
 */
export const ServerOnlyCause = Schema.optionalKey(Schema.Never).pipe(
  Schema.decodeTo(Schema.optionalKey(Schema.Unknown), {
    decode: SchemaGetter.omit(),
    encode: SchemaGetter.omit(),
  }),
);
