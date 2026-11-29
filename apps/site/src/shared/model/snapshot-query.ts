import { LicenceModeSchema } from '@studio/image-search/shared/model/licence.ts';
import { AspectFilterSchema, AuthenticityFilterSchema, CameraFilterSchema, DEFAULT_SNAPSHOT_FILTERS, OrientationFilterSchema, type SnapshotFilters } from '@studio/image-search/shared/model/snapshot-filters.ts';
import { Schema } from 'effect';

/**
 * The Snapshot Finder's filters as its address carries them: each one only while it differs from its default, so the
 * address of the default search is `/snapshots`, and a shared link reads the same filters back.
 */
export const SnapshotQuerySchema = Schema.Struct({
  aspect: Schema.optionalKey(AspectFilterSchema),
  authenticity: Schema.optionalKey(AuthenticityFilterSchema),
  camera: Schema.optionalKey(CameraFilterSchema),
  cameraModel: Schema.optionalKey(Schema.NonEmptyString),
  licenceMode: Schema.optionalKey(LicenceModeSchema),
  minMegapixels: Schema.optionalKey(Schema.FiniteFromString.check(Schema.isGreaterThan(0))),
  orientation: Schema.optionalKey(OrientationFilterSchema),
});

/**
 * The Snapshot Finder's filters as its address carries them, as {@link SnapshotQuerySchema} decodes them.
 */
export type SnapshotQuery = typeof SnapshotQuerySchema.Type;

/**
 * The filters a query applies: its own, and the default of every filter it leaves out.
 */
export const snapshotFilters = (query: SnapshotQuery): SnapshotFilters => {
  return {
    ...query,
    aspect: query.aspect ?? DEFAULT_SNAPSHOT_FILTERS.aspect,
    authenticity: query.authenticity ?? DEFAULT_SNAPSHOT_FILTERS.authenticity,
    camera: query.camera ?? DEFAULT_SNAPSHOT_FILTERS.camera,
    licenceMode: query.licenceMode ?? DEFAULT_SNAPSHOT_FILTERS.licenceMode,
    orientation: query.orientation ?? DEFAULT_SNAPSHOT_FILTERS.orientation,
  };
};

/**
 * The filters of the Snapshot Finder, by the names its address carries them under: every field of
 * {@link SnapshotQuerySchema}.
 */
export const SnapshotFilterNameSchema = Schema.Literals(['aspect', 'authenticity', 'camera', 'cameraModel', 'licenceMode', 'minMegapixels', 'orientation']);

/**
 * A filter of the Snapshot Finder, by the name its address carries it under.
 */
export type SnapshotFilterName = keyof SnapshotQuery & typeof SnapshotFilterNameSchema.Type;
