import { Schema } from 'effect';

/**
 * A page or state a capture spec visited and recorded, under its name `<state>/<page>`, with the build hash of the Site
 * it loaded (the `?v=` of its `hydrate.js`, absent when it loaded none, as an interaction's state does).
 */
export const CapturedVisitSchema = Schema.TaggedStruct('Visit', {
  build: Schema.OptionFromNullOr(Schema.NonEmptyString),
  name: Schema.NonEmptyString,
});

/**
 * What `verify` checked of a page or state at one capture width, under its name `<state>/<page>.<width>`: how its
 * screenshot differs from the baseline and the WCAG 2.2 AA violations axe found, none when it passed both.
 */
export const CapturedCheckSchema = Schema.TaggedStruct('Check', {
  name: Schema.NonEmptyString,
  problems: Schema.Array(Schema.NonEmptyString),
});

/**
 * What `verify` checked of a page or state at one capture width.
 */
export type CapturedCheck = typeof CapturedCheckSchema.Type;

/**
 * What a capture spec recorded of one page or state, under its name `<state>/<page>`, or checked of it at one width.
 */
const CapturedPageSchema = Schema.Union([CapturedVisitSchema, CapturedCheckSchema]);

/**
 * What a capture spec recorded of one page or state.
 */
export type CapturedPage = typeof CapturedPageSchema.Type;

/**
 * The record file a capture spec writes for every page or state, as JSON.
 */
export const CapturedPageFileSchema = Schema.fromJsonString(CapturedPageSchema);

/**
 * Folder inside a spec run's output that holds its record files.
 */
export const MEASUREMENTS_FOLDER = 'measurements';
