import type { VersionInstall } from '@microeinhundert/updates';
import { Context } from 'effect';

/**
 * Gets the Stage onto this machine: a layer of it looks for an installed one and downloads one where there is none, for
 * as long as its scope is open.
 */
export class StageInstall extends Context.Service<StageInstall, VersionInstall>()('@microeinhundert/perihelion-launcher/features/install/model/stage-install/StageInstall') {}
