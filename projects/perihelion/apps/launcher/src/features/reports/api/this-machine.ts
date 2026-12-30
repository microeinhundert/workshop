import { machineOn } from '#src/features/reports/api/machine-names.ts';

/**
 * What says whose machine this is.
 */
export const thisMachine = machineOn(globalThis.process.platform);
