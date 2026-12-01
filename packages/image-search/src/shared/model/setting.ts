import { Schema } from 'effect';

/**
 * Where the photograph was taken, from the evidence the provider holds: indoors, outdoors, or unknown without
 * evidence, or with evidence for both.
 */
export const SettingStatusSchema = Schema.Literals(['indoor', 'outdoor', 'unknown']);

/**
 * Where the photograph was taken, as {@link SettingStatusSchema} decodes it.
 */
export type SettingStatus = typeof SettingStatusSchema.Type;

/**
 * The status and the short evidence strings that explain it to the user, the categories that name the setting.
 */
export const SnapshotSettingSchema = Schema.Struct({
  reasons: Schema.Array(Schema.String),
  status: SettingStatusSchema,
});

/**
 * The status and its evidence, as {@link SnapshotSettingSchema} decodes it.
 */
export type SnapshotSetting = typeof SnapshotSettingSchema.Type;

/**
 * The setting a search holds the photograph to: any, indoors or outdoors.
 */
export const SettingFilterSchema = Schema.Literals(['any', 'indoor', 'outdoor']);

/**
 * The setting a search holds the photograph to, as {@link SettingFilterSchema} decodes it.
 */
export type SettingFilter = typeof SettingFilterSchema.Type;

/**
 * How the setting filter treats a photograph without evidence: the lenient mode keeps it, the strict mode drops it.
 */
export const SettingModeSchema = Schema.Literals(['lenient', 'strict']);

/**
 * How the setting filter treats a photograph without evidence, as {@link SettingModeSchema} decodes it.
 */
export type SettingMode = typeof SettingModeSchema.Type;
