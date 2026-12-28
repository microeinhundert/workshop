import { assert, expectTypeOf, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { thrownText } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import type { VersionList } from '#src/features/version-list/model/version-list.ts';
import { type Version, VersionNumber } from '#src/features/version-list/model/version.ts';
import { PLAYER, VIEWER, type ViewerVersion } from '#tests/helpers/example-products.ts';
import { COMMON, handSigned, LISTED, newKey, VIEWER_LIST } from '#tests/helpers/hand-signed.ts';

/**
 * Reads the Version list of the viewer, whose Versions have fields of their own.
 */
const readViewerList = listVerifier(VIEWER);

/**
 * Reads the Version list of the player, whose Versions have none.
 */
const readPlayerList = listVerifier(PLAYER);

layer(Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)))('Reading a signed Version list', (it) => {
  it.effect('gives its number and every Version it names, with the fields the product adds', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;

      const older = {
        ...LISTED,
        protocol: 2,
        version: VersionNumber.make('1.3.0'),
      };

      const { text } = yield* handSigned(
        {
          ...VIEWER_LIST,
          versions: [older, LISTED],
        },
        [key],
      );

      const list = yield* readViewerList(text, [key.publicBytes]);

      expectTypeOf(list).toEqualTypeOf<VersionList<ViewerVersion>>();

      deepStrictEqual(list, {
        ...VIEWER_LIST,
        versions: [older, LISTED],
      });
    });
  });

  it.effect('gives each Version of a product that adds no fields', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;

      const { text } = yield* handSigned(
        {
          product: 'invalid.example.player',
          sequence: 1,
          versions: [COMMON],
        },
        [key],
      );

      const { versions } = yield* readPlayerList(text, [key.publicBytes]);

      expectTypeOf(versions).toEqualTypeOf<readonly Version[]>();

      deepStrictEqual(versions, [COMMON]);
    });
  });

  it.effect('passes over what a later signing says beside what it knows', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;

      const { text } = yield* handSigned(
        {
          ...VIEWER_LIST,
          later: true,
          versions: [
            {
              ...LISTED,
              later: 'of its own',
            },
          ],
        },
        [key],
      );

      const list = yield* readViewerList(text, [key.publicBytes]);

      deepStrictEqual(list, {
        ...VIEWER_LIST,
        versions: [LISTED],
      });
    });
  });

  it.effect.each([
    {
      field: 'program',
      title: 'without a field the product adds',
      version: COMMON,
    },
    {
      field: 'protocol',
      title: 'with a field of the product that its schema refuses',
      version: {
        ...LISTED,
        protocol: 0,
      },
    },
    {
      field: 'program',
      title: 'whose program lies outside its folder',
      version: {
        ...LISTED,
        program: '../Viewer',
      },
    },
    {
      field: 'sha256',
      title: 'without a field every Version has',
      version: {
        ...LISTED,
        sha256: undefined,
      },
    },
    {
      field: 'version',
      title: 'whose number is no Semantic Version',
      version: {
        ...LISTED,
        version: '1.4',
      },
    },
  ])('trusts no list that names a Version $title', ({ field, version }) => {
    return Effect.gen(function* () {
      const key = yield* newKey;

      const { text } = yield* handSigned(
        {
          ...VIEWER_LIST,
          versions: [version],
        },
        [key],
      );

      const failure = yield* Effect.flip(readViewerList(text, [key.publicBytes]));

      assert.strictEqual(failure._tag, 'VersionListUntrusted');
      assert.include(thrownText(failure.cause), `["versions"][0]["${field}"]`);
    });
  });

  it.effect.each([
    {
      sequence: undefined,
    },
    {
      sequence: 0,
    },
    {
      sequence: 1.5,
    },
  ])('trusts no list whose number is $sequence', ({ sequence }) => {
    return Effect.gen(function* () {
      const key = yield* newKey;

      const { text } = yield* handSigned(
        {
          ...VIEWER_LIST,
          sequence,
          versions: [LISTED],
        },
        [key],
      );

      const failure = yield* Effect.flip(readViewerList(text, [key.publicBytes]));

      assert.strictEqual(failure._tag, 'VersionListUntrusted');
      assert.include(thrownText(failure.cause), '["sequence"]');
    });
  });
});
