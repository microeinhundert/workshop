import { Schema } from 'effect';

/**
 * A session's record that it changed a branch in a working copy: the working copy's `root` and the `branch` its `HEAD`
 * was on. Post hooks write Touches; stop checks judge only what the session touched, so a session with no Touch is never
 * blocked.
 */
export const TouchSchema = Schema.Struct({
  branch: Schema.String,
  root: Schema.String,
});

/**
 * A Touch.
 */
export type Touch = typeof TouchSchema.Type;

/**
 * Writes a Touch as the JSON text of its state entry.
 */
export const encodeTouch = Schema.encodeEffect(Schema.fromJsonString(TouchSchema));

/**
 * Reads a Touch from the JSON text of its state entry.
 */
export const decodeTouch = Schema.decodeEffect(Schema.fromJsonString(TouchSchema));
