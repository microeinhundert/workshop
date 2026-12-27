import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, Record, String, Struct } from 'effect';

import { HOUSE_PLUGIN } from '#src/app/house-plugin.ts';
import { bannedMemberRules } from '#src/app/lint/registry/banned-member-rules.ts';
import { registryParts, RuleArea } from '#src/features/rule-scaffold/lib/rule-registry.ts';

/**
 * A suite of `tests/app/lint/`: the file it is in and the rule it is named after.
 */
interface Suite {
  readonly file: string;
  readonly name: string;
}

/**
 * The suites a file of `tests/app/lint/` runs its cases under (`ruleTester.run('house/no-loops', …)`).
 */
const suitesIn = (file: string, source: string): readonly Suite[] => {
  return pipe(
    source,
    String.matchAll(/[rR]uleTester\.run\('house\/([^']+)'/gu),
    Array.fromIterable,
    Array.map(([, name]) => {
      return {
        file,
        name: name ?? '',
      };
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

      const suites = yield* Effect.forEach(
        files,
        (file) => {
          return Effect.map(fileSystem.readFileString(path.join(directory, file)), (source) => {
            return suitesIn(file, source);
          });
        },
        {
          concurrency: 1,
        },
      );

      const names = Array.map(Array.flatten(suites), Struct.get('name'));
      const registered = Record.keys(HOUSE_PLUGIN.plugin.rules);
      const untested = Array.difference(registered, [...names, ...Record.keys(bannedMemberRules)]);

      const unknown = Array.filter(Array.flatten(suites), ({ name }) => {
        return !Array.contains(registered, name);
      });

      assert.deepStrictEqual(unknown, [], 'A suite is named after no rule the house plugin registers: name it `house/<rule>`, also where it is one of several files of a rule');
      assert.deepStrictEqual(untested, [], 'A registered rule has no suite in tests/app/lint/');
    });
  });
});
