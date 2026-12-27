import { ByteSize, Duration, Number, String } from 'effect';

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
export const sentTenths = ({ sent, size }: UploadProgress) => {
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
export const progressLine = (name: string, progress: UploadProgress, elapsed: Duration.Duration) => {
  return String.concat(`Uploading ${name}: ${sentTenths(progress) * 10} % (${shownBytes(progress.sent)} of ${shownBytes(progress.size)}`, `${pace(progress, elapsed)})`);
};
