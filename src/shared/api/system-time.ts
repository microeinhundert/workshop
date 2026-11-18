import { Clock, Effect } from 'effect';

import type { TimeSource } from '@/shared/model/ports';
export const systemTime: TimeSource = {
  millis: Clock.currentTimeMillis,
  timestamp: Clock.currentTimeMillis.pipe(Effect.map((millis) => new Date(millis).toISOString())),
  sleep: (milliseconds) => Effect.sleep(milliseconds),
};
