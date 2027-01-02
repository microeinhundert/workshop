import { Level } from '@microeinhundert/perihelion-remote-control';
import { Number, Schema } from 'effect';

import { ClipId } from '#src/shared/model/clip.ts';
import { ClipBeats, FadeBeats, ShowBeat } from '#src/shared/model/show-time.ts';

/**
 * The beats a Clip has to itself in its Lane.
 */
export const SLOT_BEATS = 128;

/**
 * What a Clip is laid out by: its length and its fades, as shares of the most each may be.
 */
export const Shares = Schema.Struct({
  fadeIn: Level,
  fadeOut: Level,
  fadeRamp: Level,
  isChangedByHand: Schema.Boolean,
  length: Level,
});

/**
 * What a Clip is laid out by.
 */
export type Shares = typeof Shares.Type;

/**
 * Where the Clip of a slot lies in its Lane.
 */
export const placeOf = (lane: string, slot: number, { isChangedByHand, length }: Shares) => {
  return {
    id: ClipId.make(`${lane}-${slot}`),
    isChangedByHand,
    lengthBeats: ClipBeats.make(Number.max(1, SLOT_BEATS * length)),
    startBeat: ShowBeat.make(slot * SLOT_BEATS),
  };
};

/**
 * Its fades and their ramp, each up to half its length.
 */
export const fadesOf = (lengthBeats: number, { fadeIn, fadeOut, fadeRamp }: Shares) => {
  return {
    fadeInBeats: FadeBeats.make((lengthBeats / 2) * fadeIn),
    fadeOutBeats: FadeBeats.make((lengthBeats / 2) * fadeOut),
    fadeRampBeats: FadeBeats.make((lengthBeats / 2) * fadeRamp),
  };
};
