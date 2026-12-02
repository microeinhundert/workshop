import { CountryCodeSchema } from '@microeinhundert/studio-image-search/shared/model/geography/country-code.ts';
import { PlaceIdSchema } from '@microeinhundert/studio-image-search/shared/model/geography/place-id.ts';
import { LicenceModeSchema } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import { LocationEvidenceFilterSchema } from '@microeinhundert/studio-image-search/shared/model/location-filter.ts';
import { SceneSchema } from '@microeinhundert/studio-image-search/shared/model/scene.ts';
import { SettingFilterSchema, SettingModeSchema } from '@microeinhundert/studio-image-search/shared/model/setting.ts';
import { AspectFilterSchema, AuthenticityFilterSchema, CameraFilterSchema, DEFAULT_SNAPSHOT_FILTERS, MAX_TEXT_LENGTH, OrientationFilterSchema, SearchTextSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-filters.ts';
import { Effect, Schema, SchemaTransformation, String } from 'effect';

/**
 * The free text of an address: words past the limit of a search are cut at it, so a shared or hand-edited link searches
 * the words the search takes instead of losing all of them.
 */
const AddressTextSchema = Schema.NonEmptyString.pipe(
  Schema.decodeTo(
    SearchTextSchema,
    SchemaTransformation.transform({
      decode: String.slice(0, MAX_TEXT_LENGTH),
      encode: (text) => {
        return text;
      },
    }),
  ),
);

/**
 * The Snapshot Finder's filters as its address carries them: a filter the address leaves out, or carries with a value
 * it does not take, decodes to its default, and the route prints a filter only while it differs from its default, so
 * the address of the default search is `/snapshots` and a shared link reads the same filters back.
 */
export const SnapshotQuerySchema = Schema.Struct({
  aspect: AspectFilterSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_SNAPSHOT_FILTERS.aspect))),
  authenticity: AuthenticityFilterSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_SNAPSHOT_FILTERS.authenticity))),
  camera: CameraFilterSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_SNAPSHOT_FILTERS.camera))),
  cameraModel: Schema.optionalKey(Schema.NonEmptyString),
  country: Schema.optionalKey(CountryCodeSchema),
  licenceMode: LicenceModeSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_SNAPSHOT_FILTERS.licenceMode))),
  locationEvidence: LocationEvidenceFilterSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_SNAPSHOT_FILTERS.locationEvidence))),
  minMegapixels: Schema.optionalKey(Schema.FiniteFromString.check(Schema.isGreaterThan(0))),
  orientation: OrientationFilterSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_SNAPSHOT_FILTERS.orientation))),
  place: Schema.optionalKey(PlaceIdSchema),
  scene: Schema.optionalKey(SceneSchema),
  setting: SettingFilterSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_SNAPSHOT_FILTERS.setting))),
  settingMode: SettingModeSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_SNAPSHOT_FILTERS.settingMode))),
  text: Schema.optionalKey(AddressTextSchema),
});

/**
 * The Snapshot Finder's filters as its address carries them, as {@link SnapshotQuerySchema} decodes them: every filter
 * the search applies, the scene preset and the free text included.
 */
export type SnapshotQuery = typeof SnapshotQuerySchema.Type;

/**
 * The Snapshot Finder's search before a person narrows it, from the same defaults its address decodes to: every
 * filter at its default, no camera model, no minimum size, no country and no place.
 */
export const DEFAULT_SNAPSHOT_QUERY: SnapshotQuery = DEFAULT_SNAPSHOT_FILTERS;

/**
 * The filters of the Snapshot Finder, by the names its address carries them under: every field of
 * {@link SnapshotQuerySchema}.
 */
export const SnapshotFilterNameSchema = Schema.Literals([
  'aspect',
  'authenticity',
  'camera',
  'cameraModel',
  'country',
  'licenceMode',
  'locationEvidence',
  'minMegapixels',
  'orientation',
  'place',
  'scene',
  'setting',
  'settingMode',
  'text',
] as const satisfies readonly (keyof typeof SnapshotQuerySchema.fields)[]);

/**
 * A filter of the Snapshot Finder, by the name its address carries it under.
 */
export type SnapshotFilterName = typeof SnapshotFilterNameSchema.Type;
