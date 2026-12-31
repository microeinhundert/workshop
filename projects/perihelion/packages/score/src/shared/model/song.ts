import { upToLength } from '@microeinhundert/perihelion-remote-control';
import { Schema } from 'effect';

/**
 * A title or an artist.
 */
const SongText = Schema.String.check(upToLength(200));

/**
 * The song a Score is written for, in words for people.
 */
export const Song = Schema.Struct({
  artist: SongText.annotate({
    description: 'Who made it. Left out, it is not known.',
  }).pipe(Schema.optionalKey),
  title: SongText.annotate({
    description: 'Its title. A Track without one gives the name of its file.',
  }),
}).pipe(
  Schema.encodeKeys({
    artist: 'Artist',
    title: 'Title',
  }),
);
