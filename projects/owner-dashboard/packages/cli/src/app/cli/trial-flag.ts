import { Flag } from 'effect/cli';

/**
 * Whether the trial page is meant, and not the one of the owner.
 */
export const trialFlag = Flag.Boolean('trial').pipe(Flag.withDefault(false), Flag.withDescription('Work for the private trial page, and leave the page of the owner alone'));
