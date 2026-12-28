import { Function, Option, Schema } from 'effect';

import type { AnnouncedArtist } from '#src/features/announcement/model/announced-artist.ts';
import { spokenName } from '#src/features/announcement/model/spoken-name.ts';

/**
 * The two parts of an announcement. The Opening says each at a moment of its own, so each is a sound of its own.
 */
export const AnnouncementPart = Schema.Literals(['greeting', 'welcome']);

/**
 * One of the two parts.
 */
export type AnnouncementPart = typeof AnnouncementPart.Type;

/**
 * What the voice says in each part.
 */
export const AnnouncementWords = Schema.Record(AnnouncementPart, Schema.String);

/**
 * What the voice says in each part.
 */
export type AnnouncementWords = typeof AnnouncementWords.Type;

/**
 * Each part as the bytes of a WAV file.
 */
export const AnnouncementSounds = Schema.Record(AnnouncementPart, Schema.Uint8Array);

/**
 * Each part as the bytes of a WAV file.
 */
export type AnnouncementSounds = typeof AnnouncementSounds.Type;

/**
 * What the voice says for an artist, and the generic words where there is none or none it can say. The dots make the
 * voice pause before the name.
 */
export const announcementWords = (artist: Option.Option<AnnouncedArtist>): AnnouncementWords => {
  return {
    greeting: 'Ladies and gentlemen.',
    welcome: Option.match(Option.flatMap(artist, spokenName), {
      onNone: Function.constant('Welcome to Perihelion.'),
      onSome: (name) => {
        return `Please welcome... ${name}!`;
      },
    }),
  };
};
