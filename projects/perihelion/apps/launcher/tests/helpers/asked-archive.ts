import { Effect, Option, Stream } from 'effect';

import { archiveFrom } from '#src/features/install/api/stage-releases.ts';
import { SourceUnreachable } from '#src/features/install/model/install-failures.ts';
import { SourceFault } from '#src/features/install/model/source-failures.ts';
import { A_RELEASE, A_SOURCE, ARCHIVE_ADDRESS } from '#tests/helpers/scripted-source.ts';

/**
 * The request for the whole archive, as it is stored.
 */
export const WHOLE_REQUEST = {
  address: ARCHIVE_ADDRESS,
  encoding: Option.some('identity'),
  range: Option.none<string>(),
};

/**
 * The failure the Launcher shows where the source answers in a way it does not take.
 */
export const unreachable = (message: string) => {
  return SourceUnreachable.make({
    cause: SourceFault.make({
      message,
    }),
  });
};

/**
 * Asks for the archive from a byte on, beside the list where the list names no other address, and reads the answer to
 * its end: the byte it starts at, and its text.
 */
export const archiveText = Effect.fnUntraced(function* (asked: number, archive?: string) {
  const source = yield* A_SOURCE;

  const release = {
    ...A_RELEASE,
    archive: archive ?? A_RELEASE.archive,
  };

  const { bytes, start } = yield* archiveFrom(source, release, asked);
  const text = yield* Stream.mkString(Stream.decodeText(bytes));

  return {
    start,
    text,
  };
}, Effect.scoped);
