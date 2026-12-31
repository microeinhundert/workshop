import type { TrackId } from '@microeinhundert/perihelion-remote-control';
import { Music, MUSIC_VERSION, SCORE_VERSION, scoreFor } from '@microeinhundert/perihelion-score';
import { ByteSize, Effect, Option } from 'effect';

import { refusedText } from '#src/shared/model/file-refusals.ts';
import { fileReaderOf, type FileRefused } from '#src/shared/model/read-file.ts';
import { MusicUnreadable, ScoreUnreadable } from '#src/shared/model/reader-failures.ts';

/**
 * Reads the text of a file of a Track's music.
 */
const readMusicFile = fileReaderOf({
  document: Music,
  largest: ByteSize.mebibytes(4),
  version: MUSIC_VERSION,
});

/**
 * What a failure of the reader is made of, by what the file is.
 */
const failureOf = (what: string, { cause, count, refusals }: FileRefused) => {
  const said = {
    count,
    message: `${what} cannot be read:\n${refusedText({
      count,
      refusals,
    })}`,
    refusals,
  };

  if (Option.isNone(cause)) {
    return said;
  }

  return {
    ...said,
    cause: cause.value,
  };
};

/**
 * Reads the music of a Track from the text of its file.
 */
export const readMusic = Effect.fn('readMusic')(function* (text: string) {
  return yield* readMusicFile(text).pipe(
    Effect.mapError((refused) => {
      return MusicUnreadable.make(failureOf('The music', refused));
    }),
  );
});

/**
 * What reads the Scores of one Track, each from the text of its file. It is made once for a Track and reads as many as
 * an editor writes. The Score of another Track is refused: its Clips would lie on beats of other music.
 */
export const scoreReaderFor = (track: TrackId) => {
  const readScoreFile = fileReaderOf({
    document: scoreFor(track),
    largest: ByteSize.mebibytes(16),
    version: SCORE_VERSION,
  });

  return Effect.fn('readScore')(function* (text: string) {
    return yield* readScoreFile(text).pipe(
      Effect.mapError((refused) => {
        return ScoreUnreadable.make(failureOf('The Score', refused));
      }),
    );
  });
};
