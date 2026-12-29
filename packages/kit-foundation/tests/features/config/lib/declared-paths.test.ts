import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { isConfigRelative, looseningResolvers, relativeFileLoosenings, resolveDeclaredPath } from '#src/features/config/lib/declared-paths.ts';

/**
 * Where a path is resolved: the folder of the configuration file that declares
 * it, when known, and the folder a path with no rule of its own starts from.
 */
const resolved = (file: string, configFolder: Option.Option<string>) => {
  return resolveDeclaredPath(file, {
    configFolder,
    fallback: '/repository',
  });
};

layer(NodeServices.layer)('Declared paths', (it) => {
  it('tells a path that starts with ./ or ../ from every other', () => {
    assert.deepStrictEqual([isConfigRelative('./a.txt'), isConfigRelative('../a.txt'), isConfigRelative('a.txt'), isConfigRelative('/a.txt'), isConfigRelative('~/a.txt'), isConfigRelative('..a')], [true, true, false, false, false, false]);
  });

  it.effect('resolves ./ and ../ against the folder of the declaring configuration', () => {
    return Effect.gen(function* () {
      const found = [yield* resolved('./data/list.txt', Option.some('/central')), yield* resolved('../shared/list.txt', Option.some('/central/config'))];

      assert.deepStrictEqual(found, ['/central/data/list.txt', '/central/shared/list.txt']);
    });
  });

  it.effect('resolves a bare path against the fallback folder and keeps an absolute one', () => {
    return Effect.gen(function* () {
      const found = [yield* resolved('data/list.txt', Option.some('/central')), yield* resolved('/etc/list.txt', Option.some('/central'))];

      assert.deepStrictEqual(found, ['/repository/data/list.txt', '/etc/list.txt']);
    });
  });

  it.effect('resolves the paths of each side of an overridden entry against the folder of its own configuration', () => {
    return Effect.gen(function* () {
      const resolvers = yield* looseningResolvers({
        central: Option.some('/repository/config'),
        local: Option.some('/repository'),
      });

      assert.deepStrictEqual([resolvers.central('./x'), resolvers.local('./x'), resolvers.central('../x'), resolvers.central('x'), resolvers.local('x')], ['/repository/config/x', '/repository/x', '/repository/x', '/x', '/x']);
    });
  });

  it.effect('resolves ./ against the fallback folder when no configuration declares it', () => {
    return Effect.gen(function* () {
      const found = yield* resolved('./list.txt', Option.none());

      assert.strictEqual(found, '/repository/list.txt');
    });
  });

  it('counts a ./ or ../ path an extending entry repeats from another folder as a loosening, at any depth of its options', () => {
    const loosenings = relativeFileLoosenings(
      {
        central: {
          lists: [{ file: './list.txt' }],
          other: '../other.txt',
        },
        local: {
          lists: [{ file: './list.txt' }, { file: './more.txt' }],
          other: 'other.txt',
        },
      },
      {
        central: Option.some('/central'),
        local: Option.some('/repository'),
      },
    );

    assert.deepStrictEqual(loosenings, ['reads ./list.txt from its own folder, not from the folder of the configuration it extends; write the path absolute, or leave the entry to the extended configuration']);
  });

  it('passes over the numbers, flags and nulls both entries repeat, which name no file', () => {
    const options = {
      limit: 3,
      nested: [true, null],
    };

    const loosenings = relativeFileLoosenings(
      {
        central: options,
        local: options,
      },
      {
        central: Option.some('/central'),
        local: Option.some('/repository'),
      },
    );

    assert.deepStrictEqual(loosenings, []);
  });

  it('finds no loosening when both entries are declared in the same folder, or a folder is unknown', () => {
    const options = {
      central: {
        file: './list.txt',
      },
      local: {
        file: './list.txt',
      },
    };

    const found = [
      relativeFileLoosenings(options, {
        central: Option.some('/central'),
        local: Option.some('/central'),
      }),
      relativeFileLoosenings(options, {
        central: Option.none(),
        local: Option.some('/repository'),
      }),
      relativeFileLoosenings(
        {
          central: undefined,
          local: undefined,
        },
        {
          central: Option.some('/central'),
          local: Option.some('/repository'),
        },
      ),
    ];

    assert.deepStrictEqual(found, [[], [], []]);
  });
});
