import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Option, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { archiveFrom } from '#src/features/install/api/stage-releases.ts';
import { SourceUnreachable } from '#src/features/install/model/install-failures.ts';
import { SourceFault } from '#src/features/install/model/source-failures.ts';
import { A_RELEASE, A_SOURCE, ARCHIVE_ADDRESS, askedOf, type SourceAnswers } from '#tests/helpers/scripted-source.ts';

/**
 * How long the source may be silent.
 */
const PATIENCE = Duration.seconds(30);

/**
 * The request for the whole archive, as it is stored.
 */
const WHOLE_REQUEST = {
  address: ARCHIVE_ADDRESS,
  encoding: Option.some('identity'),
  range: Option.none<string>(),
};

/**
 * The failure the Launcher shows where the source answers in a way it does not take.
 */
const unreachable = (message: string) => {
  return SourceUnreachable.make({
    cause: SourceFault.make({
      message,
    }),
  });
};

/**
 * Where an answer sends the Launcher on to.
 */
const redirectedTo = (location: string) => {
  return () => {
    return new Response(null, {
      headers: {
        location,
      },
      status: 302,
    });
  };
};

/**
 * Asks for the archive from a byte on, and reads the answer to its end: the byte it starts at, and its text.
 */
const archiveText = Effect.fnUntraced(function* (asked: number) {
  const source = yield* A_SOURCE;
  const { bytes, start } = yield* archiveFrom(source, A_RELEASE, asked);
  const text = yield* Stream.mkString(Stream.decodeText(bytes));

  return {
    start,
    text,
  };
}, Effect.scoped);

/**
 * How asking for the archive from a byte on fails, and what was asked of the source.
 */
const archiveRefusal = (answers: SourceAnswers, asked: number) => {
  return askedOf(answers, Effect.flip(archiveText(asked)));
};

describe('Asking the source of the Stage', () => {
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

  it.effect('follows the source to another https address', () => {
    return Effect.gen(function* () {
      const { value } = yield* askedOf(
        {
          [ARCHIVE_ADDRESS]: redirectedTo('https://storage.invalid/archive'),
          'https://storage.invalid/archive': () => {
            return new Response('0123456789');
          },
        },
        archiveText(0),
      );

      assert.strictEqual(value.text, '0123456789');
    });
  });

  it.effect.each([
    {
      origin: 'http://storage.invalid',
    },
    {
      origin: 'http://127.0.0.1:8080',
    },
    {
      origin: 'https://localhost:8080',
    },
    {
      origin: 'https://localhost.:8080',
    },
    {
      origin: 'https://app.localhost',
    },
    {
      origin: 'https://127.0.0.2:8080',
    },
    {
      origin: 'https://0.0.0.0:8080',
    },
    {
      origin: 'https://[::1]:8080',
    },
    {
      origin: 'https://[::ffff:7f00:1]:8080',
    },
  ])('does not follow an https source to $origin, and names no more of the address than that', ({ origin }) => {
    return Effect.gen(function* () {
      const address = `${origin}/archive?token=secret`;

      const { asked, value } = yield* archiveRefusal(
        {
          [address]: () => {
            return new Response('0123456789');
          },
          [ARCHIVE_ADDRESS]: redirectedTo(address),
        },
        0,
      );

      deepStrictEqual(value, unreachable(`The source leads to ${origin}, which is not safe to ask.`));
      deepStrictEqual(asked, [WHOLE_REQUEST]);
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

      const fiber = yield* forkUntilSleeping(archiveRefusal(answers, 0), PATIENCE);

      yield* TestClock.adjust(PATIENCE);
      const { value } = yield* Fiber.join(fiber);

      deepStrictEqual(value, unreachable('The source was silent for 30s.'));
    });
  });
});
