import type { VersionInstall } from '@microeinhundert/updates';
import { Context } from 'effect';

/**
 * Gets the Stage onto this machine and keeps it current: a layer of it looks for an installed one, downloads one where
 * there is none and gets a newer one where there is, for as long as its scope is open.
 */
export class StageInstall extends Context.Service<StageInstall, VersionInstall>()('@microeinhundert/perihelion-launcher/features/install/model/stage-install/StageInstall') {}
