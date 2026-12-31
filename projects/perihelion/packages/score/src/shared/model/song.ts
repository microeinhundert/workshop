import { upToComposedLength } from '@microeinhundert/perihelion-remote-control';
import { Schema } from 'effect';

/**
 * The most characters of a title or an artist. A title may be the name of a file, which has no more.
 */
const MOST_CHARACTERS = 255;

/**
 * A title or an artist, with what the reference says of it. It is said of
 * the text and not of its check, where the reference does not read it.
 */
const songText = (description: string) => {
  return Schema.String.annotate({
    description,
  }).check(upToComposedLength(MOST_CHARACTERS));
};

/**
 * The song a Score is written for, in words for people.
 */
export const Song = Schema.Struct({
  artist: Schema.optionalKey(songText('Who made it. Left out, it is not known.')),
  title: songText('Its title. A Track without one gives the name of its file.'),
}).pipe(
  Schema.encodeKeys({
    artist: 'Artist',
    title: 'Title',
  }),
);
