import { Predicate } from 'effect';

import type { Lane, LaneSource } from '#src/features/config/model/release-config.ts';

/**
 * The name a lane source goes by in a message: the literal, or `push`.
 */
export const sourceName = (source: LaneSource) => {
  if (Predicate.isString(source)) {
    return source;
  }

  return 'push';
};

/**
 * Whether a lane receives versioned releases.
 */
export const isReleaseLane = (lane: Lane) => {
  return lane.source === 'release';
};
