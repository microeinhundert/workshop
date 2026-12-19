import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Predicate, Record, Schema } from 'effect';

import { referenceModel, rootCommand } from '#tooling/reference/reference-model.ts';

/**
 * The parts of the configuration's JSON Schema the docs read: its properties, each with its description.
 */
const decodeConfiguration = Schema.decodeUnknownEffect(
  Schema.Struct({
    properties: Schema.Record(
      Schema.String,
      Schema.Struct({
        description: Schema.optionalKey(Schema.String),
      }),
    ),
    required: Schema.Array(Schema.String),
  }),
);

layer(NodeServices.layer)('referenceModel', (it) => {
  it.effect('lists every command of the command line with its flags, and the global flags', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      const paths = Array.map(reference.commands, (command) => {
        return Array.join(command.path, ' ');
      });

      assert.sameMembers(
        [...paths],
        ['workspace-checks', 'workspace-checks check', 'workspace-checks baseline', 'workspace-checks baseline sync', 'workspace-checks baseline check', 'workspace-checks config', 'workspace-checks config check', 'workspace-checks explain'],
      );

      const check = Array.findFirst(reference.commands, (command) => {
        return Array.join(command.path, ' ') === 'workspace-checks check';
      });

      assert.deepStrictEqual(
        Option.map(check, (command) => {
          return Array.map(command.flags, (flag) => {
            return flag.name;
          });
        }),
        Option.some(['check', 'json', 'root']),
      );
      assert.isTrue(
        Array.some(reference.globalFlags, (flag) => {
          return flag.name === 'config';
        }),
      );
    });
  });

  it.effect('fails with a failure that names the missing root command where the tree lists no command', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(rootCommand([]));

      assert.strictEqual(failure._tag, 'ReferenceRootMissing');
      assert.include(failure.message, 'root command');
    });
  });

  it.effect("holds the configuration's JSON Schema, each top-level key described", () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;
      const configuration = yield* decodeConfiguration(reference.configuration);

      assert.sameMembers(Record.keys(configuration.properties), ['baseline', 'checks', 'extend', 'layout', 'names', 'naming', 'projectFiles']);
      assert.sameMembers([...configuration.required], ['checks']);
      assert.isTrue(
        Array.every(Record.values(configuration.properties), (property) => {
          return Predicate.isNotUndefined(property.description);
        }),
      );
    });
  });

  it.effect('lists every built-in constructor with the JSON Schema of its options and the options an entry without any gets', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      const names = Array.map(reference.checks, (check) => {
        return check.name;
      });

      const parity = Array.findFirst(reference.checks, (check) => {
        return check.name === 'mcp-parity';
      });

      assert.deepStrictEqual(names, ['location', 'nesting', 'name', 'entry-module', 'dependency', 'mention', 'retired-name', 'repository-name', 'project-files', 'broken-link', 'mcp-parity', 'vite-plus-pins', 'unused-exports']);
      assert.deepStrictEqual(
        Option.map(parity, (check) => {
          return check.defaults;
        }),
        Option.some({
          claude: '.mcp.json',
          codex: '.codex/config.toml',
        }),
      );
      assert.isTrue(
        Option.exists(parity, (check) => {
          return Predicate.hasProperty(check.options, 'properties');
        }),
      );
    });
  });

  it.effect('names the exit code of a pass, of a repository that does not match its baseline and of any other failure', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.deepStrictEqual(
        Array.map(reference.exitCodes, (exitCode) => {
          return exitCode.code;
        }),
        [0, 1, 2],
      );
    });
  });
});
