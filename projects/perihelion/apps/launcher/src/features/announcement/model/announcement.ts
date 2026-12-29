import { Duration, Function, Option, Schema } from 'effect';

import type { AnnouncedArtist } from '#src/features/announcement/model/announced-artist.ts';
import { SpokenFault, spokenFault, spokenName } from '#src/features/announcement/model/spoken-name.ts';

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
 * The longest welcome the Launcher has the Stage speak: the room the Opening's sound leaves a
 * welcome. The Stage itself speaks none of more than 5.25 (`OpeningSound::LongestWelcomeSeconds`
 * and `WelcomeToleranceSeconds`), a quarter of a second over this, so what the Launcher serves
 * is never left out there for its length. A longer one is replaced by the generic words.
 */
export const LONGEST_WELCOME = Duration.seconds(5);

/**
 * What became of an announcement: `asWorded` where its sounds are there as they were asked
 * for, `withoutName` where its welcome came out longer than {@link LONGEST_WELCOME} and
 * the generic words are served in its place, and `absent` where there is nothing to serve.
 */
export const MadeAnnouncement = Schema.Literals(['absent', 'asWorded', 'withoutName']);

/**
 * What became of an announcement.
 */
export type MadeAnnouncement = typeof MadeAnnouncement.Type;

/**
 * What the voice says for an artist, and the generic words where there is
 * none or none it can say. The dots make the voice pause before the name.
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

/**
 * The words for no artist, which also take the place of a welcome that came out too long.
 */
export const GENERIC_WORDS = announcementWords(Option.none());

/**
 * Why an artist is welcomed without the name although one was given, before anything is spoken: the voice cannot say
 * it, or it is longer than the voice is given to say. None where the name is said, or where there is no artist.
 */
export const unsaidName = (artist: Option.Option<AnnouncedArtist>): Option.Option<'tooLong' | 'unsayable'> => {
  return Option.flatMap(artist, (known) => {
    if (Option.isSome(spokenName(known))) {
      return Option.none();
    }

    return Option.some(Option.exists(spokenFault(known.name), SpokenFault.isAnyOf(['TooLong'])) ? 'tooLong' : 'unsayable');
  });
};
