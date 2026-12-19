import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, Record, String } from 'effect';

import { HOUSE_PLUGIN } from '#src/app/house-plugin.ts';
import { bannedMemberRules } from '#src/app/lint/registry/banned-member-rules.ts';
import { registryParts, RuleArea } from '#src/shared/lib/rule-scaffold.ts';

/**
 * The rule names a suite of `tests/app/lint/` runs its cases under (`ruleTester.run('house/no-loops', …)`).
 */
const testedNames = (source: string): readonly string[] => {
  return pipe(
    source,
    String.matchAll(/[rR]uleTester\.run\('house\/([^' ]+)[^']*'/gu),
    Array.fromIterable,
    Array.map(([, name]) => {
      return name ?? '';
    }),
  );
};

layer(NodeServices.layer)('the house plugin', (it) => {
  it.effect('spreads the registry of every part of every area, so a rule the scaffolder files there is registered', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const source = yield* fileSystem.readFileString(path.join(import.meta.dirname, '../../src/app/house-plugin.ts'));

      const missing = pipe(
        RuleArea.literals,
        Array.flatMap(registryParts),
        Array.filter((part) => {
          return !String.includes(source, `'./lint/registry/${part}-rules.ts'`);
        }),
      );

      assert.deepStrictEqual(missing, []);
    });
  });

  it.effect('configures every rule of the plugin, and no other, under the namespace', () => {
    return Effect.sync(() => {
      const configured = Array.map(Record.keys(HOUSE_PLUGIN.plugin.rules), (name) => {
        return `house/${name}`;
      });

      assert.sameMembers(Record.keys(HOUSE_PLUGIN.rules), configured);
    });
  });

  it.effect('has a suite under its registered name for every rule (the banned-member rules share one), and none under another name', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = path.join(import.meta.dirname, 'lint');

      const entries = yield* fileSystem.readDirectory(directory, {
        recursive: true,
      });

      const files = Array.filter(entries, String.endsWith('.test.ts'));

      const sources = yield* Effect.forEach(
        files,
        (file) => {
          return fileSystem.readFileString(path.join(directory, file));
        },
        {
          concurrency: 1,
        },
      );

      const names = Array.flatMap(sources, testedNames);
      const registered = Record.keys(HOUSE_PLUGIN.plugin.rules);
      const unknown = Array.difference(names, registered);
      const untested = Array.difference(registered, [...names, ...Record.keys(bannedMemberRules)]);

      assert.deepStrictEqual(unknown, [], 'A suite names a rule the house plugin does not register');
      assert.deepStrictEqual(untested, [], 'A registered rule has no suite in tests/app/lint/');
    });
  });
});
