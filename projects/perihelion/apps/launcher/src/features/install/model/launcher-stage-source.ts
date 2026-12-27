import type { VersionSource } from '@microeinhundert/updates';
import { Context, Option } from 'effect';

/**
 * The source this build of the Launcher downloads the Stage from, none where it was built without one.
 */
export const LauncherStageSource = Context.Reference<Option.Option<VersionSource>>('@microeinhundert/perihelion-launcher/features/install/model/launcher-stage-source/LauncherStageSource', {
  defaultValue: Option.none,
});
