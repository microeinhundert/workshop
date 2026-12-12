export { COMMONS_IMAGE_HOSTS } from '#src/features/commons/model/commons-image-hosts.ts';

export { FLICKR_IMAGE_HOSTS } from '#src/features/flickr/model/flickr-image-hosts.ts';

export { OPENVERSE_IMAGE_HOSTS } from '#src/features/openverse/model/openverse-image-hosts.ts';

export { type AuthenticityStatus, AuthenticityStatusSchema } from '#src/shared/model/authenticity.ts';

export { type SnapshotCamera } from '#src/shared/model/camera.ts';

export { CalendarDateSchema, CaptureDateEvidence, type CaptureDatePrecision } from '#src/shared/model/capture-date.ts';

export { type FilterRule } from '#src/shared/model/eligibility.ts';

export { CountryCodeSchema } from '#src/shared/model/geography/country-code.ts';

export { countryNameOf } from '#src/shared/model/geography/country-names.ts';

export { PlaceIdSchema } from '#src/shared/model/geography/place-id.ts';

export { placeOf, PLACES } from '#src/shared/model/geography/places.ts';

export { isLicenceAllowed, type LicenceKind, LicenceKindSchema, type LicenceMode, LicenceModeSchema, licenceObligations } from '#src/shared/model/licence.ts';

export { LocationEvidenceFilterSchema } from '#src/shared/model/location-filter.ts';

export { ProviderBlocks } from '#src/shared/model/provider-blocks.ts';

export { type Scene, scenePresetOf, SceneSchema } from '#src/shared/model/scene.ts';

export { SettingFilterSchema, SettingModeSchema, type SettingStatus, SettingStatusSchema, type SnapshotSetting } from '#src/shared/model/setting.ts';

export { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';

export { type SnapshotDetail, SnapshotDetailSchema, type SnapshotExif } from '#src/shared/model/snapshot-detail.ts';

export { SNAPSHOT_ORIGINAL_HOSTS, SNAPSHOT_VARIANT_HOSTS } from '#src/shared/model/snapshot-download-hosts.ts';

export { MAX_ORIGINAL_BYTES, requireDownloadTarget, SnapshotDownloadOffer, snapshotDownloadOffer, type SnapshotDownloadTarget, type SnapshotDownloadVariant, SnapshotDownloadVariantSchema } from '#src/shared/model/snapshot-download-target.ts';

export {
  LicenceNotPermitted,
  LicenceUnknown,
  OriginalUnavailable,
  ProviderNotConfigured,
  ProviderRateLimited,
  ProviderRestricted,
  ProviderUnavailable,
  type SnapshotCursorError,
  type SnapshotDownloadRefusal,
  SnapshotDownloadRefusalSchema,
  SnapshotNotFoundError,
  SnapshotProviderError,
  type SnapshotProviderFailureReason,
  SnapshotProviderFailureReasonSchema,
} from '#src/shared/model/snapshot-failures.ts';

export { fileMediaTypeOf, type SnapshotFileMediaType } from '#src/shared/model/snapshot-file-format.ts';

export { manifestFileName, snapshotFileName } from '#src/shared/model/snapshot-file-name.ts';

export { AspectFilterSchema, AuthenticityFilterSchema, CameraFilterSchema, DEFAULT_SNAPSHOT_FILTERS, MAX_TEXT_LENGTH, OrientationFilterSchema, SearchTextSchema, SnapshotFiltersSchema } from '#src/shared/model/snapshot-filters.ts';

export { type SnapshotId, SnapshotIdSchema, type SnapshotProviderName, SnapshotProviderNameSchema } from '#src/shared/model/snapshot-id.ts';

export { type LocationEvidence, type SnapshotLocation, SnapshotLocationSchema, UNKNOWN_LOCATION } from '#src/shared/model/snapshot-location.ts';

export { snapshotManifest, SnapshotManifestSchema } from '#src/shared/model/snapshot-manifest.ts';

export { type Originated, originKeyOf, originOf, originsOf } from '#src/shared/model/snapshot-origins.ts';

export { ProviderStatusSchema, type SnapshotPage, SnapshotPageSchema, type SnapshotScan, type SnapshotSearchStart, SnapshotSearchStartSchema } from '#src/shared/model/snapshot-page.ts';

export { type ProviderPage, type ProviderSearch, SnapshotProviders } from '#src/shared/model/snapshot-provider.ts';

export { RELEASES_NOTICE } from '#src/shared/model/snapshot-releases-notice.ts';

export { requireDownloadRights } from '#src/shared/model/snapshot-rights.ts';

export { PixelSizeSchema, type Snapshot, SnapshotLicenceSchema, SnapshotSchema } from '#src/shared/model/snapshot.ts';
