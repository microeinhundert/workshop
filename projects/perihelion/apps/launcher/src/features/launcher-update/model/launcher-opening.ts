import type { AppOpening } from '@microeinhundert/updates/mac-app';
import { Context } from 'effect';

/**
 * What the start of the Launcher that runs has found out before anything of it was open: whether it is a newer one that
 * has yet to show that it works, and whether one was set aside since it was last open.
 */
export class LauncherOpening extends Context.Service<LauncherOpening, AppOpening>()('@microeinhundert/perihelion-launcher/features/launcher-update/model/launcher-opening/LauncherOpening') {}
