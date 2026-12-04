import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigProvider, Effect, Option } from 'effect';

import { declaredPath, isConfigRelative } from '#src/features/config/lib/declared-path.ts';

/**
 * Where a path is resolved: the folder of the configuration file that declares it, when known, and the folder a path
 * with no rule of its own starts from.
 */
const resolved = (file: string, configFolder: Option.Option<string>) => {
  return declaredPath(file, {
    configFolder,
    fallback: '/repository',
  }).pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({
        HOME: '/home/user',
      }),
    ),
  );
};

layer(NodeServices.layer)('declaredPath', (it) => {
  it('tells a path that starts with ./ or ../ from every other', () => {
    assert.deepStrictEqual([isConfigRelative('./a.txt'), isConfigRelative('../a.txt'), isConfigRelative('a.txt'), isConfigRelative('/a.txt'), isConfigRelative('~/a.txt'), isConfigRelative('..a')], [true, true, false, false, false, false]);
  });

  it.effect('resolves ./ and ../ against the folder of the declaring configuration', () => {
    return Effect.gen(function* () {
      const found = [yield* resolved('./data/list.txt', Option.some('/central')), yield* resolved('../shared/list.txt', Option.some('/central/config'))];

      assert.deepStrictEqual(found, ['/central/data/list.txt', '/central/shared/list.txt']);
    });
  });

  it.effect('resolves every other path as before: the fallback folder, absolute, or ~/ in the home folder', () => {
    return Effect.gen(function* () {
      const found = [yield* resolved('data/list.txt', Option.some('/central')), yield* resolved('/etc/list.txt', Option.some('/central')), yield* resolved('~/list.txt', Option.some('/central'))];

      assert.deepStrictEqual(found, ['/repository/data/list.txt', '/etc/list.txt', '/home/user/list.txt']);
    });
  });

  it.effect('resolves ./ against the fallback folder when no configuration declares it', () => {
    return Effect.gen(function* () {
      const found = yield* resolved('./list.txt', Option.none());

      assert.strictEqual(found, '/repository/list.txt');
    });
  });
});
