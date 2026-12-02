import { Schema } from 'effect';

/**
 * Whether the user has connected an image provider credential.
 */
export const ConnectionStateSchema = Schema.Struct({
  connected: Schema.Boolean,
});
