import { ModuleSizesSchema } from '@microeinhundert/studio-vite-plugins/bundle-modules';
import { Schema } from 'effect';

/**
 * A count of bytes or milliseconds, which is never negative.
 */
const MeasureSchema = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));

/**
 * One script or stylesheet a page loaded from the Site's assets: its path and its size as sent and gzipped.
 */
const CapturedAssetSchema = Schema.Struct({
  bytes: MeasureSchema,
  gzipBytes: MeasureSchema,
  path: Schema.NonEmptyString,
});

/**
 * One script or stylesheet a page loaded from the Site's assets.
 */
export type CapturedAsset = typeof CapturedAssetSchema.Type;

/**
 * The Web Vitals of a page load, each the median of the loads measured: Largest Contentful Paint, Cumulative Layout
 * Shift, First Contentful Paint, Time to First Byte and Total Blocking Time (the long tasks' time over 50 ms, the lab
 * proxy for Interaction to Next Paint), in milliseconds except the unitless layout shift.
 */
const LoadVitalsSchema = Schema.Struct({
  cls: MeasureSchema,
  fcp: MeasureSchema,
  lcp: MeasureSchema,
  tbt: MeasureSchema,
  ttfb: MeasureSchema,
});

/**
 * The Web Vitals of a page load.
 */
export type LoadVitals = typeof LoadVitalsSchema.Type;

/**
 * A page a capture loaded by its address: the scripts and stylesheets it loaded, the build hash of the Site it loaded
 * (the `?v=` of its `hydrate.js`, absent when it loaded none) and its load's Web Vitals.
 */
export const CapturedLoadSchema = Schema.TaggedStruct('Load', {
  assets: Schema.Array(CapturedAssetSchema),
  build: Schema.OptionFromNullOr(Schema.NonEmptyString),
  name: Schema.NonEmptyString,
  path: Schema.NonEmptyString,
  vitals: LoadVitalsSchema,
});

/**
 * A state a capture reached by an interaction on a loaded page, with the Interaction to Next Paint it took in
 * milliseconds.
 */
export const CapturedInteractionSchema = Schema.TaggedStruct('Interaction', {
  inp: MeasureSchema,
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
 * The size of every module of the Site's browser bundle a page loaded, by its name, under the name
 * `<state>/bundle-modules`: the length of its final code, tree-shaken and minified, as the dev server serves it
 * (`moduleSizes` of `@microeinhundert/studio-vite-plugins/bundle-modules`). Every load of a state writes it again, since every page loads
 * the same bundle.
 */
export const CapturedModulesSchema = Schema.TaggedStruct('Modules', {
  name: Schema.NonEmptyString,
  sizes: ModuleSizesSchema,
});

/**
 * What a capture spec measured of one page or state, under its name `<state>/<page>`, or checked of it at one width,
 * and the module sizes of the bundle its pages loaded.
 */
const CapturedPageSchema = Schema.Union([CapturedLoadSchema, CapturedInteractionSchema, CapturedCheckSchema, CapturedModulesSchema]);

/**
 * What a capture spec measured of one page or state.
 */
export type CapturedPage = typeof CapturedPageSchema.Type;

/**
 * The measurement file a capture spec writes for every page or state, as JSON.
 */
export const CapturedPageFileSchema = Schema.fromJsonString(CapturedPageSchema);

/**
 * Folder inside a spec run's output that holds its measurement files.
 */
export const MEASUREMENTS_FOLDER = 'measurements';
