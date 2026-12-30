import { Function, Schema, Struct } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { Rate, TransportSeconds } from '#src/shared/model/show-measures.ts';
import { StageTransport } from '#src/shared/model/stage-transport.ts';

/**
 * `FPerihelionTransport`, the command of `SetTransport`, its moment and its rate each a `TOptional`.
 */
export const WireTransport = StageTransport.mapFields(
  Struct.evolve({
    rate: Function.constant(deskOptional('Rate', Rate)),
    seconds: Function.constant(deskOptional('Seconds', TransportSeconds)),
  }),
).pipe(
  Schema.encodeKeys({
    isPlaying: 'bIsPlaying',
    rate: 'Rate',
    seconds: 'Seconds',
  }),
);

/**
 * `FPerihelionNextAct`, the command of `NextAct`, which carries nothing: the stage jumps to the next Act.
 */
export const WireNextAct = Schema.Struct({});
