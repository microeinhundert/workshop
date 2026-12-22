import { assert, describe, it } from '@effect/vitest';
import { assertSuccess, assertTrue } from '@effect/vitest/utils';
import { mistypedAt } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Result, Schema } from 'effect';

import { entryConstructor, undecodableOptions } from '#src/features/config/model/entry-constructor.ts';

/**
 * The options of a demo constructor: the paths it allows, none by default.
 */
const AllowOptionsSchema = Schema.Struct({
  allow: Schema.Array(Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
});

/**
 * A constructor that may only narrow what it allows, on by default.
 */
const ALLOW = entryConstructor({
  defaultId: 'allow',
  loosenings: (central, local) => {
    return Array.map(Array.difference(local.allow, central.allow), (path) => {
      return `allows ${path}`;
    });
  },
  name: 'allow',
  options: AllowOptionsSchema,
});

/**
 * A constructor without loosenings, which runs only where an entry names it.
 */
const PLAIN = entryConstructor({
  name: 'plain',
  options: AllowOptionsSchema,
});

describe('Entry constructor', () => {
  it('keeps its name and default id', () => {
    assert.deepStrictEqual([ALLOW.name, ALLOW.defaultId, PLAIN.defaultId], ['allow', Option.some('allow'), Option.none()]);
  });

  it("decodes an entry's options with the Schema's defaults", () => {
    assertSuccess(ALLOW.decodeOptions({}), {
      allow: [],
    });
  });

  it('refuses a key the options do not name, naming it', () => {
    const decoded = ALLOW.decodeOptions({
      alow: ['a'],
    });

    assertTrue(Result.isFailure(decoded));
    assert.include(undecodableOptions('allow-paths', decoded.failure), 'the options of allow-paths do not decode (');
    assert.include(decoded.failure.message, 'alow');
  });

  it('hands its resolvers to the loosenings, and leaves a path as written without them', () => {
    const PATHS = entryConstructor({
      loosenings: (central, local, resolvers) => {
        const written = Array.map(local.allow, resolvers.local);
        const allowed = Array.map(central.allow, resolvers.central);

        return Array.map(Array.difference(written, allowed), (path) => {
          return `allows ${path}`;
        });
      },
      name: 'paths',
      options: AllowOptionsSchema,
    });

    const options = {
      allow: ['./a'],
    };

    assertSuccess(PATHS.requireLoosenings(options, options), []);
    assertSuccess(
      PATHS.requireLoosenings(options, options, {
        central: (file) => {
          return `/central/${file}`;
        },
        local: (file) => {
          return `/local/${file}`;
        },
      }),
      ['allows /local/./a'],
    );
  });

  it('names each way the local options loosen the extended ones', () => {
    assertSuccess(
      ALLOW.requireLoosenings(
        {
          allow: ['a'],
        },
        {
          allow: ['a', 'b', 'c'],
        },
      ),
      ['allows b', 'allows c'],
    );
  });

  it('finds no loosening in options that only tighten', () => {
    assertSuccess(
      ALLOW.requireLoosenings(
        {
          allow: ['a', 'b'],
        },
        {
          allow: ['a'],
        },
      ),
      [],
    );
  });

  it('fails when either options do not decode', () => {
    const loosenings = ALLOW.requireLoosenings(
      {
        allow: 'a',
      },
      {
        allow: [],
      },
    );

    assertTrue(Result.isFailure(loosenings));
    assert.strictEqual(loosenings.failure.message, mistypedAt(['allow'], Schema.Array(Schema.String).ast));
  });

  it('accepts options written the same way from a constructor that cannot compare them', () => {
    assertSuccess(
      PLAIN.requireLoosenings(
        {
          allow: ['a'],
        },
        {
          allow: ['a'],
        },
      ),
      [],
    );
  });

  it('refuses changed options from a constructor that cannot compare them', () => {
    assertSuccess(
      PLAIN.requireLoosenings(
        {
          allow: ['a'],
        },
        {
          allow: [],
        },
      ),
      ['changes options its constructor cannot compare; keep them as the extended configuration has them'],
    );
  });
});
