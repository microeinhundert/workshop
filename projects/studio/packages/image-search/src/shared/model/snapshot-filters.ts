import { Schema } from 'effect';

import { CountryCodeSchema } from '#src/shared/model/geography/country-code.ts';
import { PlaceIdSchema } from '#src/shared/model/geography/place-id.ts';
import { LicenceModeSchema } from '#src/shared/model/licence.ts';
import { LocationEvidenceFilterSchema } from '#src/shared/model/location-filter.ts';
import { SceneSchema } from '#src/shared/model/scene.ts';
import { SettingFilterSchema, SettingModeSchema } from '#src/shared/model/setting.ts';

/**
 * The most characters of free text a search takes.
 */
export const MAX_TEXT_LENGTH = 200;

/**
 * The free text of a search, at most {@link MAX_TEXT_LENGTH} characters. It passes to the provider as typed, so a
 * provider's search operators (CirrusSearch's quotes, `OR`, `-` and `incategory:`) work in it.
 */
export const SearchTextSchema = Schema.NonEmptyString.check(
  Schema.isMaxLength(MAX_TEXT_LENGTH, {
    message: `Search words are at most ${MAX_TEXT_LENGTH} characters`,
  }),
);

/**
 * The shape of the original: any, wider than tall, taller than wide, or square (a ratio within 5% of one).
 */
export const OrientationFilterSchema = Schema.Literals(['any', 'landscape', 'portrait', 'square']);

/**
 * The shape of the original, as {@link OrientationFilterSchema} decodes it.
 */
export type OrientationFilter = typeof OrientationFilterSchema.Type;

/**
 * The aspect ratio of the original, in either orientation, within 3%.
 */
export const AspectFilterSchema = Schema.Literals(['any', '3:2', '4:3', '16:9', '1:1']);

/**
 * The aspect ratio of the original, as {@link AspectFilterSchema} decodes it.
 */
export type AspectFilter = typeof AspectFilterSchema.Type;

/**
 * What took the photograph.
 */
export const CameraFilterSchema = Schema.Literals(['any', 'camera', 'phone']);

/**
 * What took the photograph, as {@link CameraFilterSchema} decodes it.
 */
export type CameraFilter = typeof CameraFilterSchema.Type;

/**
 * How strictly authenticity is held: every photograph that is not refused, or only the creator's own straight out of
 * camera statements.
 */
export const AuthenticityFilterSchema = Schema.Literals(['reviewable', 'sooc-declared']);

/**
 * How strictly authenticity is held, as {@link AuthenticityFilterSchema} decodes it.
 */
export type AuthenticityFilter = typeof AuthenticityFilterSchema.Type;

/**
 * The filters of a search, on top of the capture-date rule that always holds: besides the rules that judge a
 * photograph, the scene preset and the free text that become the words the provider searches for. A country and a
 * shortcut place ask for where the photograph was taken; `locationEvidence` says whether inferred locations count too.
 */
export const SnapshotFiltersSchema = Schema.Struct({
  aspect: AspectFilterSchema,
  authenticity: AuthenticityFilterSchema,
  camera: CameraFilterSchema,
  cameraModel: Schema.optionalKey(Schema.NonEmptyString),
  country: Schema.optionalKey(CountryCodeSchema),
  licenceMode: LicenceModeSchema,
  locationEvidence: LocationEvidenceFilterSchema,
  minMegapixels: Schema.optionalKey(Schema.Finite.check(Schema.isGreaterThan(0))),
  orientation: OrientationFilterSchema,
  place: Schema.optionalKey(PlaceIdSchema),
  scene: Schema.optionalKey(SceneSchema),
  setting: SettingFilterSchema,
  settingMode: SettingModeSchema,
  text: Schema.optionalKey(SearchTextSchema),
});

/**
 * The filters of a search, as {@link SnapshotFiltersSchema} decodes it.
 */
export type SnapshotFilters = typeof SnapshotFiltersSchema.Type;

/**
 * The filters a search starts with: the strict ones only.
 */
export const DEFAULT_SNAPSHOT_FILTERS: SnapshotFilters = {
  aspect: 'any',
  authenticity: 'reviewable',
  camera: 'any',
  licenceMode: 'commercial',
  locationEvidence: 'strict',
  orientation: 'any',
  setting: 'any',
  settingMode: 'lenient',
};
