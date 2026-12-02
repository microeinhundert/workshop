import { PlaceIdSchema } from '@microeinhundert/studio-image-search/shared/model/geography/place-id.ts';
import { SceneSchema } from '@microeinhundert/studio-image-search/shared/model/scene.ts';
import { SettingFilterSchema } from '@microeinhundert/studio-image-search/shared/model/setting.ts';
import { SnapshotCursorSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-cursor.ts';
import { OrientationFilterSchema, SearchTextSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-filters.ts';
import type { SnapshotSearchStart } from '@microeinhundert/studio-image-search/shared/model/snapshot-page.ts';
import { Schema, Struct } from 'effect';

import type { SnapshotPreferences } from '#src/features/snapshots/model/snapshot-choices.ts';

/**
 * The most snapshots a model is shown of one search page; the page ends there and its cursor continues right after it.
 */
export const MAX_FOUND_SNAPSHOTS = 12;

/**
 * What a model narrows a snapshot search by: free text, a place and a scene preset, the orientation, indoors or
 * outdoors, a minimum size in megapixels and the cursor of the page to continue after. What a request names replaces the
 * person's saved default of that filter (a minimum size, the orientation, the setting, the place or the scene), and every
 * other filter stays the saved default. Only the licence mode is fixed: no request relaxes it.
 */
export const SnapshotFindRequestSchema = Schema.Struct({
  cursor: Schema.optionalKey(SnapshotCursorSchema),
  minMegapixels: Schema.optionalKey(Schema.Finite.check(Schema.isGreaterThan(0))),
  orientation: Schema.optionalKey(OrientationFilterSchema),
  place: Schema.optionalKey(PlaceIdSchema),
  scene: Schema.optionalKey(SceneSchema),
  setting: Schema.optionalKey(SettingFilterSchema),
  text: Schema.optionalKey(SearchTextSchema),
});

/**
 * What a model narrows a snapshot search by, as {@link SnapshotFindRequestSchema} decodes it.
 */
export type SnapshotFindRequest = typeof SnapshotFindRequestSchema.Type;

/**
 * The search a request starts: the person's saved defaults, narrowed by what the request names, under the saved licence
 * mode whatever the request carries.
 */
export const searchStartOf = (preferences: SnapshotPreferences, request: SnapshotFindRequest): SnapshotSearchStart => {
  return {
    ...Struct.pick(request, ['cursor']),
    filters: {
      ...preferences,
      ...Struct.omit(request, ['cursor']),
      licenceMode: preferences.licenceMode,
    },
    pageSize: MAX_FOUND_SNAPSHOTS,
  };
};
