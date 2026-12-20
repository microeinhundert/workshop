import { Schema } from 'effect';

/**
 * The version an engine install records in `Engine/Build/Build.version`, accepted only for Unreal Engine 5.9, the
 * version the project's targets and settings are written for (`BuildSettingsVersion.V8`,
 * `EngineIncludeOrderVersion.Unreal5_9`).
 */
export const EngineVersion = Schema.fromJsonString(
  Schema.Struct({
    MajorVersion: Schema.Literal(5),
    MinorVersion: Schema.Literal(9),
  }),
);
