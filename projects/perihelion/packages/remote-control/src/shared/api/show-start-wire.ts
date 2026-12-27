import { Function, Schema, Struct } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { AnnouncementId, ArtistName, ShowPhase, ShowStart } from '#src/shared/model/show-start.ts';

/**
 * `FPerihelionShowStart`, the command of `StartShow`.
 */
export const WireShowStart = ShowStart.mapFields(
  Struct.evolve({
    announcement: Function.constant(deskOptional('Announcement', AnnouncementId)),
    artist: Function.constant(deskOptional('Artist', ArtistName)),
  }),
).pipe(
  Schema.encodeKeys({
    announcement: 'Announcement',
    artist: 'Artist',
    hasOpening: 'bHasOpening',
  }),
);

/**
 * `FPerihelionSkipOpening`, the command of `SkipOpening`, which carries nothing: the stage ends the Opening that plays.
 */
export const WireSkipOpening = Schema.Struct({});

/**
 * `EPerihelionPhase` by the names Remote Control writes.
 */
export const WireShowPhase = Schema.Literals(['Opening', 'Show']).transform(ShowPhase.literals);
