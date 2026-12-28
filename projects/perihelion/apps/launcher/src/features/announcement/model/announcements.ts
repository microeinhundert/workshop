import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Context, type Effect, type Option } from 'effect';

import type { AnnouncedArtist } from '#src/features/announcement/model/announced-artist.ts';

/**
 * The announcements of the Opening.
 */
interface AnnouncementsPort {
  /**
   * Has an artist announced, or the generic words said where none is known: gives at once what the Stage asks for the
   * announcement by, and has it made in the background unless it is kept from before. One that still waits for the
   * voice is given up for the next, so of several only the last asked for is made for sure. It never fails and
   * never waits: where an announcement cannot be made, the log says why and the Stage finds none.
   */
  readonly announce: (artist: Option.Option<AnnouncedArtist>) => Effect.Effect<AnnouncementId>;
  /**
   * What the Stage is started with, so that it finds the announcements. Nothing where they cannot be served.
   */
  readonly stageVariables: { readonly [Name in string]: string };
}

/**
 * The announcements of the Opening: a layer of it makes them, keeps them and serves them to the Stage, for as long as
 * its scope is open.
 */
export class Announcements extends Context.Service<Announcements, AnnouncementsPort>()('@microeinhundert/perihelion-launcher/features/announcement/model/announcements') {}
