import { Schema } from 'effect';

/**
 * The state a server render ships in the page's `#state` script (`HtmlServer.serializeState`): every instance's
 * state by path, beside the render's own entries, such as the settled queries (`~query`) and the instances it deferred
 * to the browser (`~deferred`). Decoded from the script's JSON before the browser hydrates with it.
 */
export const RenderedStateSchema = Schema.StructWithRest(
  Schema.Struct({
    '~deferred': Schema.String.pipe(Schema.Array, Schema.optionalKey),
    '~key': Schema.optionalKey(Schema.String),
    '~props': Schema.optionalKey(Schema.Unknown),
    '~query': Schema.optionalKey(Schema.Unknown),
    '~reported': Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
    '~static': Schema.optionalKey(Schema.Boolean),
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);
