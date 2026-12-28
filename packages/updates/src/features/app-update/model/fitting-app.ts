import type { RunningApp } from '#src/features/app-update/model/app-update-settings.ts';
import { meetsSystem } from '#src/features/app-update/model/system-order.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';

/**
 * Whether a Version is for the machine an app runs on and for the macOS that machine has.
 */
export const fitsBeside = ({ platform, system }: RunningApp) => {
  return (version: MacAppVersion) => {
    return version.platform === platform && meetsSystem(system, version.minimumSystem);
  };
};
