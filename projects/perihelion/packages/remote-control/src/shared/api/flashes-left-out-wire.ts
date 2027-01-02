import { Function, Schema, Struct } from 'effect';

import { reported } from '#src/shared/api/reported-fields.ts';
import { FlashesLeftOut, FlashesOfClips } from '#src/shared/model/flashes-left-out.ts';

/**
 * `FPerihelionFlashesOfClips`, an entry of the list.
 */
const WireFlashesOfClips = FlashesOfClips.pipe(
  Schema.encodeKeys({
    beats: 'Beats',
    clips: 'Clips',
    tooSoonAfter: 'TooSoonAfter',
  }),
);

/**
 * `FPerihelionFlashesLeftOut` by its fields, as its reference tells it.
 */
export const WireFlashesLeftOut = FlashesLeftOut.mapFields(
  Struct.evolve({
    flashes: Function.constant(Schema.optionalKey(Schema.Array(WireFlashesOfClips))),
  }),
).pipe(
  Schema.encodeKeys({
    flashes: 'Flashes',
    isLooking: 'bIsLooking',
    score: 'Score',
  }),
);

/**
 * `FPerihelionFlashesLeftOut` as `GetFlashesLeftOut` answers it, where every field is written.
 */
export const WireReportedFlashesLeftOut = reported(WireFlashesLeftOut);
