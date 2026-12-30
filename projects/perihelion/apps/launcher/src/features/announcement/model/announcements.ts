import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Context, type Effect, type Option, type Predicate, type Stream } from 'effect';

import type { AnnouncedArtist } from '#src/features/announcement/model/announced-artist.ts';
import type { VoiceState } from '#src/features/announcement/model/voice-state.ts';

/**
 * A Show whose Opening an announcement is for.
 */
export interface AnnouncedShow<Failure> {
  /**
   * Starts the Show with what the Stage asks for the announcement by.
   */
  readonly begin: (id: AnnouncementId) => Effect.Effect<void, Failure>;
  /**
   * Whether a failure says that the Show has surely not begun. After any other
   * one it may have, as where the Stage took the command and its answer was lost.
   */
  readonly isRefused: Predicate.Predicate<Failure>;
  /**
   * Waits until the Opening of the Show has ended, was skipped, or is gone with its Stage.
   */
  readonly over: Effect.Effect<void>;
}

/**
 * The announcements of the Opening.
 */
interface AnnouncementsPort {
  /**
   * Starts a Show and has its artist announced, or the generic words said where none is known. The announcement is made
   * in the background, unless it is kept from before, so the Show begins at once. It fails only where the Show does:
   * where an announcement cannot be made, the log says why and the Stage finds none.
   *
   * What a Show has begun with, or may have, is made whatever else is asked for, until its Opening is over or another
   * Show has surely begun. Only then, or where its Show was refused, is one that still waits for the voice given up.
   * Shows that are asked for at once begin one after the other, announced or not.
   */
  readonly announce: <Failure>(artist: Option.Option<AnnouncedArtist>, show: AnnouncedShow<Failure>) => Effect.Effect<AnnouncementId, Failure>;
  /**
   * Starts a Show without an Opening, for which there is nothing to announce, in
   * its turn among the others. The Opening of the Show before has ended with it.
   */
  readonly beginUnannounced: <Failure>(begin: Effect.Effect<void, Failure>) => Effect.Effect<void, Failure>;
  /**
   * What the Stage is started with, so that it finds the announcements. Nothing where they cannot be served.
   */
  readonly stageVariables: { readonly [Name in string]: string };
  /**
   * How the voice is, now and from now on.
   */
  readonly voice: Stream.Stream<VoiceState>;
}

/**
 * The announcements of the Opening: a layer of it makes them, keeps
 * them and serves them to the Stage, for as long as its scope is open.
 */
export class Announcements extends Context.Service<Announcements, AnnouncementsPort>()('@microeinhundert/perihelion-launcher/features/announcement/model/announcements') {}
