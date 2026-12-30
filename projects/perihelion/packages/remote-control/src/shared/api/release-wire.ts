import { Function, Schema, Struct } from 'effect';

import { ControlSource, ProgrammerChannel, ReleaseCommand } from '#src/shared/model/programmer-channel.ts';

/**
 * `EPerihelionControlSource` by the names Remote Control reads and writes.
 */
export const WireControlSource = Schema.Literals(['Playback', 'Programmer']).transform(ControlSource.literals);

/**
 * `EPerihelionChannel` by the names Remote Control reads and writes.
 */
const WireChannel = Schema.Literals(['Show', 'Fixtures', 'Trusses', 'Lasers', 'Strobes', 'PixelLines', 'Screens']).transform(ProgrammerChannel.literals);

/**
 * `FPerihelionRelease`, the command of `Release`: a release of every channel is written without its list, as `{}`.
 */
export const WireRelease = ReleaseCommand.mapFields(
  Struct.evolve({
    channels: Function.constant(Schema.optionalKey(Schema.Array(WireChannel))),
  }),
).pipe(
  Schema.encodeKeys({
    channels: 'Channels',
  }),
);
