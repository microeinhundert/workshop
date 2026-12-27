import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Option } from 'effect';

import { archiveText, unreachable, WHOLE_REQUEST } from '#tests/helpers/asked-archive.ts';
import { ARCHIVE_ADDRESS, askedOf } from '#tests/helpers/scripted-source.ts';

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

describe('The addresses the source of the Stage leads to', () => {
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

  it.effect('asks another host for the archive and the storage behind it, each query as it is written', () => {
    return Effect.gen(function* () {
      const published = 'https://files.invalid/stage.tar.gz?name=the%20stage';
      const stored = 'https://storage.invalid/archive?rscd=attachment%3B+filename%3Dstage&sig=a%2Bb%3D&type=the%20stage';

      const { asked, value } = yield* askedOf(
        {
          [published]: redirectedTo(stored),
          [stored]: () => {
            return new Response('456789', {
              headers: {
                'content-range': 'bytes 4-9/10',
              },
              status: 206,
            });
          },
        },
        archiveText(4, published),
      );

      deepStrictEqual(asked, [
        {
          ...WHOLE_REQUEST,
          address: published,
          range: Option.some('bytes=4-'),
        },
        {
          ...WHOLE_REQUEST,
          address: stored,
          range: Option.some('bytes=4-'),
        },
      ]);
      assert.strictEqual(value.text, '456789');
    });
  });

  it.effect.each([
    {
      origin: 'http://files.invalid',
    },
    {
      origin: 'https://localhost:8080',
    },
  ])('does not ask $origin for the archive, although an https list names it', ({ origin }) => {
    return Effect.gen(function* () {
      const { asked, value } = yield* askedOf({}, Effect.flip(archiveText(0, `${origin}/stage.tar.gz?token=secret`)));

      deepStrictEqual(value, unreachable(`The source leads to ${origin}, which is not safe to ask.`));
      deepStrictEqual(asked, []);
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

      const { asked, value } = yield* askedOf(
        {
          [address]: () => {
            return new Response('0123456789');
          },
          [ARCHIVE_ADDRESS]: redirectedTo(address),
        },
        Effect.flip(archiveText(0)),
      );

      deepStrictEqual(value, unreachable(`The source leads to ${origin}, which is not safe to ask.`));
      deepStrictEqual(asked, [WHOLE_REQUEST]);
    });
  });
});
