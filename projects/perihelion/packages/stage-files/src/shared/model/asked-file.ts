import { AnnouncementId } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Option, Schema } from 'effect';

/**
 * The two parts of an Announcement. The Opening says each at a moment of its own, so each is a sound of its own.
 */
export const AnnouncementPart = Schema.Literals(['greeting', 'welcome']);

/**
 * One of the two parts.
 */
export type AnnouncementPart = typeof AnnouncementPart.Type;

/**
 * The SHA-256 of a content in 64 small hexadecimal digits: neither a path nor an address is one.
 */
const contentHash = Schema.String.check(
  Schema.isPattern(/^[\da-f]{64}$/u, {
    expected: '64 digits, 0 to 9 and a to f',
  }),
);

/**
 * What the sound of a Track is asked for by: its hash. The music
 * of a Track may be corrected and it stays the same Track.
 */
export const TrackId = contentHash.pipe(Schema.brand('TrackId'));

/**
 * What the sound of a Track is asked for by.
 */
export type TrackId = typeof TrackId.Type;

/**
 * What the music of a Track is asked for by: the hash of its document.
 */
export const MusicId = contentHash.pipe(Schema.brand('MusicId'));

/**
 * What the music of a Track is asked for by.
 */
export type MusicId = typeof MusicId.Type;

/**
 * What a Score is asked for by: the hash of its document.
 */
export const ScoreId = contentHash.pipe(Schema.brand('ScoreId'));

/**
 * What a Score is asked for by.
 */
export type ScoreId = typeof ScoreId.Type;

/**
 * What a Stage may ask for. Nothing else has an address.
 */
export const AskedFile = Schema.TaggedUnion({
  AnnouncementSound: {
    id: AnnouncementId,
    part: AnnouncementPart,
  },
  Music: {
    id: MusicId,
  },
  Score: {
    id: ScoreId,
  },
  TrackSound: {
    id: TrackId,
  },
});

/**
 * What a Stage may ask for.
 */
export type AskedFile = typeof AskedFile.Type;

/**
 * The address of a part of an Announcement.
 */
const readAnnouncementSound = Schema.decodeUnknownOption(Schema.TemplateLiteralParser(['/', AnnouncementId, '/', AnnouncementPart, '.wav']));

/**
 * The address of the music of a Track.
 */
const readMusic = Schema.decodeUnknownOption(Schema.TemplateLiteralParser(['/music/', MusicId, '.json']));

/**
 * The address of a Score.
 */
const readScore = Schema.decodeUnknownOption(Schema.TemplateLiteralParser(['/scores/', ScoreId, '.json']));

/**
 * The address of the sound of a Track.
 */
const readTrackSound = Schema.decodeUnknownOption(Schema.TemplateLiteralParser(['/tracks/', TrackId, '/sound.wav']));

/**
 * What an address names, none where it is not, letter for letter, that of a file a Stage may ask for. The
 * address is read as it was sent, so nothing in it is ever decoded, resolved or passed on but the ID.
 */
export const askedFile = (address: string): Option.Option<AskedFile> => {
  return Option.firstSomeOf<AskedFile>([
    Option.map(readTrackSound(address), ([, id]) => {
      return AskedFile.cases.TrackSound.make({
        id,
      });
    }),
    Option.map(readMusic(address), ([, id]) => {
      return AskedFile.cases.Music.make({
        id,
      });
    }),
    Option.map(readScore(address), ([, id]) => {
      return AskedFile.cases.Score.make({
        id,
      });
    }),
    Option.map(readAnnouncementSound(address), ([, id, , part]) => {
      return AskedFile.cases.AnnouncementSound.make({
        id,
        part,
      });
    }),
  ]);
};
