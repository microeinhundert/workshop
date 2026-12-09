import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Predicate, Record, Schema } from 'effect';

import { REFERENCE_LAYER } from '#tooling/reference/reference-layer.ts';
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

layer(REFERENCE_LAYER)('referenceModel', (it) => {
  it.effect('lists every command of the command line with its flags, the workflow jobs below `job` included', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      const paths = Array.map(reference.commands, (command) => {
        return Array.join(command.path, ' ');
      });

      assert.includeMembers([...paths], ['release-kit', 'release-kit plan', 'release-kit check', 'release-kit approve', 'release-kit setup', 'release-kit status', 'release-kit job build', 'release-kit job site-deployed']);

      const approve = Array.findFirst(reference.commands, (command) => {
        return Array.join(command.path, ' ') === 'release-kit approve';
      });

      assert.deepStrictEqual(
        Option.map(approve, (command) => {
          return Array.map(command.flags, (flag) => {
            return flag.name;
          });
        }),
        Option.some(['config']),
      );
      assert.isTrue(
        Array.some(reference.globalFlags, (flag) => {
          return flag.name === 'help';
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

      assert.sameMembers(Record.keys(configuration.properties), ['github', 'lanes', 'name', 'prerelease', 'targets', 'verify']);
      assert.sameMembers([...configuration.required], ['lanes', 'name', 'targets', 'verify']);
      assert.isTrue(
        Array.every(Record.values(configuration.properties), (property) => {
          return Predicate.isNotUndefined(property.description);
        }),
      );
    });
  });
});
