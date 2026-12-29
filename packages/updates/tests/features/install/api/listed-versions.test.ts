import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { archiveText, unreachable, WHOLE_REQUEST } from '#tests/helpers/asked-archive.ts';
import { ARCHIVE_ADDRESS, askedOf, type SourceAnswers } from '#tests/helpers/scripted-source.ts';

/**
 * How long the source may be silent.
 */
const PATIENCE = Duration.seconds(30);

/**
 * How asking for the archive from a byte on fails, and what was asked of the source.
 */
const archiveRefusal = (answers: SourceAnswers, asked: number) => {
  return askedOf(answers, Effect.flip(archiveText(asked)));
};

describe('Asking the source for an archive', () => {
  it.effect('asks for the whole archive as it is stored', () => {
    return Effect.gen(function* () {
      const { asked, value } = yield* askedOf(
        {
          [ARCHIVE_ADDRESS]: () => {
            return new Response('0123456789');
          },
        },
        archiveText(0),
      );

      deepStrictEqual(value, {
        start: 0,
        text: '0123456789',
      });
      deepStrictEqual(asked, [WHOLE_REQUEST]);
    });
  });

  it.effect('takes the part of the archive it asked for', () => {
    return Effect.gen(function* () {
      const { asked, value } = yield* askedOf(
        {
          [ARCHIVE_ADDRESS]: () => {
            return new Response('456789', {
              headers: {
                'content-range': 'bytes 4-9/10',
              },
              status: 206,
            });
          },
        },
        archiveText(4),
      );

      deepStrictEqual(value, {
        start: 4,
        text: '456789',
      });
      deepStrictEqual(asked, [
        {
          ...WHOLE_REQUEST,
          range: Option.some('bytes=4-'),
        },
      ]);
    });
  });

  it.effect('refuses another part of the archive than the one it asked for', () => {
    return Effect.gen(function* () {
      const { value } = yield* archiveRefusal(
        {
          [ARCHIVE_ADDRESS]: () => {
            return new Response('3456789', {
              headers: {
                'content-range': 'bytes 3-9/10',
              },
              status: 206,
            });
          },
        },
        4,
      );

      deepStrictEqual(value, unreachable('The source answered with another part of the archive than the one asked for.'));
    });
  });

  it.effect('refuses an answer that says that something went wrong', () => {
    return Effect.gen(function* () {
      const { value } = yield* archiveRefusal(
        {
          [ARCHIVE_ADDRESS]: () => {
            return new Response('gone', {
              status: 410,
            });
          },
        },
        0,
      );

      deepStrictEqual(value, unreachable('The source answered 410.'));
    });
  });

  it.effect('gives up on a source that does not answer', () => {
    return Effect.gen(function* () {
      const fiber = yield* forkUntilSleeping(archiveRefusal({}, 0), PATIENCE);

      yield* TestClock.adjust(PATIENCE);
      const { value } = yield* Fiber.join(fiber);

      deepStrictEqual(value, unreachable('The source was silent for 30s.'));
    });
  });

  it.effect('gives up on an answer that stops in the middle', () => {
    return Effect.gen(function* () {
      const answers: SourceAnswers = {
        [ARCHIVE_ADDRESS]: () => {
          return new Response(new ReadableStream<Uint8Array>());
        },
      };

      // The wait for the answer is as long as the one for its next piece, but this source answers at once, so no real
      // work holds the first one open.
      const fiber = yield* forkUntilSleeping(archiveRefusal(answers, 0), PATIENCE);

      yield* TestClock.adjust(PATIENCE);
      const { value } = yield* Fiber.join(fiber);

      deepStrictEqual(value, unreachable('The source was silent for 30s.'));
    });
  });
});
