import { ByteSize, Duration, Number, Option, String } from 'effect';

import type { UploadProgress } from '#src/shared/model/github-records.ts';

/**
 * A number of bytes as progress shows it, with one digit after the point at most.
 */
const shownBytes = (bytes: number) => {
  return ByteSize.format(ByteSize.bytes(Number.round(bytes, 0)), {
    precision: 1,
  });
};

/**
 * How many tenths of a file are sent, in whole ones.
 */
const sentTenths = ({ sent, size }: UploadProgress) => {
  const tenfold = sent * 10;

  return (tenfold - (tenfold % size)) / size;
};

/**
 * How fast an upload is and how long what is left of it takes at that pace; nothing before any time has passed.
 */
const pace = ({ sent, size }: UploadProgress, elapsed: Duration.Duration) => {
  const seconds = Duration.toSeconds(elapsed);

  if (seconds <= 0) {
    return '';
  }

  const rate = `, ${shownBytes(sent / seconds)}/s`;
  const left = Duration.seconds(Number.round(((size - sent) * seconds) / sent, 0));

  if (Duration.isZero(left)) {
    return rate;
  }

  return `${rate}, ${Duration.format(left)} left`;
};

/**
 * The line that says how far the upload of a file is, once a further tenth of it is sent.
 */
const progressLine = (name: string, progress: UploadProgress, elapsed: Duration.Duration) => {
  return String.concat(`Uploading ${name}: ${sentTenths(progress) * 10} % (${shownBytes(progress.sent)} of ${shownBytes(progress.size)}`, `${pace(progress, elapsed)})`);
};

/**
 * What was told of an upload: the bytes sent by its last piece, the tenths of
 * them, and when the upload started, in nanoseconds of the monotonic clock.
 */
interface ToldProgress {
  readonly sent: number;
  readonly startedAt: bigint;
  readonly tenths: number;
}

/**
 * An upload that starts now, of which nothing was told yet.
 */
export const startedUpload = (startedAt: bigint): ToldProgress => {
  return {
    sent: 0,
    startedAt,
    tenths: 0,
  };
};

/**
 * A piece of a file sent: the file's name, the time on the monotonic clock, and how far its upload is with it.
 */
interface SentPiece {
  readonly name: string;
  readonly now: bigint;
  readonly progress: UploadProgress;
}

/**
 * The line to tell of a piece sent, once a further tenth of the file is, and what was told then. An upload that sent
 * no more than before has started over, with this piece: its tenths and its pace start over with it.
 */
export const toldAfter = (told: ToldProgress, { name, now, progress }: SentPiece): readonly [Option.Option<string>, ToldProgress] => {
  const { startedAt, tenths } = progress.sent > told.sent ? told : startedUpload(now);

  const after: ToldProgress = {
    sent: progress.sent,
    startedAt,
    tenths: sentTenths(progress),
  };

  if (after.tenths === tenths) {
    return [Option.none(), after];
  }

  return [Option.some(progressLine(name, progress, Duration.nanos(now - startedAt))), after];
};
