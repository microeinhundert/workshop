import type { Option } from 'effect';

import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * What a capture records: its name, the resolution of its frame and, where given, how many seconds of frame times it
 * measures after the frame.
 */
export interface CaptureRequest {
  readonly name: string;
  readonly perfSeconds: Option.Option<number>;
  readonly resolution: Resolution;
}
