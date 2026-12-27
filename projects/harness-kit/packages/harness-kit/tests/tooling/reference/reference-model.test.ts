import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Record, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { FormatterPresetNameSchema } from '#src/features/format/model/formatter-presets.ts';
import { FindingReaderNameSchema } from '#src/features/lint/model/finding-readers.ts';
import { PERMISSION_PRESETS } from '#src/features/permissions/model/permission-presets.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { REFERENCE_LAYER } from '#tooling/reference/reference-layer.ts';
import { type HarnessKitReference, referenceModel } from '#tooling/reference/reference-model.ts';

/**
 * What `protocol schema` printed, as one JSON value.
 */
const decodePrinted = Schema.decodeUnknownEffect(Schema.Tuple([Schema.fromJsonString(Schema.Unknown)]));

/**
 * The words of each command the reference lists, joined by spaces.
 */
const commandLines = (reference: HarnessKitReference) => {
  return Array.map(reference.commands, (command) => {
    return Array.join(command.path, ' ');
  });
};

/**
 * The command of the reference with the given words.
 */
const commandAt = (reference: HarnessKitReference, line: string) => {
  return Effect.fromOption(
    Array.findFirst(reference.commands, (command) => {
      return Array.join(command.path, ' ') === line;
    }),
  );
};

/**
 * The built-in Policy of the reference with the given name.
 */
const policyNamed = (reference: HarnessKitReference, name: string) => {
  return Effect.fromOption(
    Array.findFirst(reference.policies, (policy) => {
      return policy.name === name;
    }),
  );
};

/**
 * Reads the properties of an object's JSON Schema.
 */
const decodeObjectSchema = Schema.decodeUnknownEffect(
  Schema.Struct({
    properties: Schema.Record(Schema.String, Schema.Unknown),
  }),
);

// A test console per case, so the protocol case reads only what its own run printed.
layer(Layer.merge(SESSION_STATE_LAYER, REFERENCE_LAYER), {
  buildPerTest: true,
})('Reference model', (it) => {
  it.effect('lists every command of the command line with its description, flags and arguments', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.includeMembers(commandLines(reference), [
        'harness-kit',
        'harness-kit hook',
        'harness-kit config',
        'harness-kit config check',
        'harness-kit explain',
        'harness-kit gates',
        'harness-kit gate',
        'harness-kit protocol',
        'harness-kit protocol schema',
        'harness-kit settings',
        'harness-kit settings sync',
        'harness-kit settings check',
        'harness-kit tracker',
      ]);

      const sync = yield* commandAt(reference, 'harness-kit settings sync');
      const hook = yield* commandAt(reference, 'harness-kit hook');

      assert.deepStrictEqual(
        Array.map(sync.flags, (flag) => {
          return flag.name;
        }),
        ['plugin', 'root'],
      );
      assert.include(sync.description, 'Write a hook entry');
      assert.deepStrictEqual(
        Array.map(hook.arguments, (argument) => {
          return argument.name;
        }),
        ['event'],
      );
    });
  });

  it.effect("names the kit's own adapters an entry's use may name", () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.deepStrictEqual(reference.adapters, ['github', 'jira']);
    });
  });

  it.effect('names the global flags, --config among them', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.includeMembers(
        Array.map(reference.globalFlags, (flag) => {
          return flag.name;
        }),
        ['config', 'help', 'version'],
      );
    });
  });

  it.effect('gives the JSON Schema of the configuration, with every top-level key', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.deepStrictEqual(
        Array.map(reference.configuration.keys, ({ name, required }) => {
          return {
            name,
            required,
          };
        }),
        [
          {
            name: 'adapters',
            required: false,
          },
          {
            name: 'extend',
            required: false,
          },
          {
            name: 'gates',
            required: false,
          },
          {
            name: 'hookBin',
            required: false,
          },
          {
            name: 'hookRuntime',
            required: false,
          },
          {
            name: 'packageManager',
            required: false,
          },
          {
            name: 'permissions',
            required: false,
          },
          {
            name: 'policies',
            required: true,
          },
          {
            name: 'projects',
            required: false,
          },
          {
            name: 'sandbox',
            required: false,
          },
          {
            name: 'stacks',
            required: false,
          },
          {
            name: 'tracker',
            required: false,
          },
        ],
      );
      assert.strictEqual(reference.configuration.schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
    });
  });

  it.effect('holds the JSON Schemas protocol schema prints', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      yield* runHarnessKit(['protocol', 'schema'], Effect.succeed(''));

      const lines = yield* TestConsole.logLines;
      const [printed] = yield* decodePrinted(lines);

      assert.deepStrictEqual(reference.protocol, printed);
    });
  });

  it.effect('lists every built-in Policy with its fail mode, timeout, default and options', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      const names = Array.map(reference.policies, (policy) => {
        return policy.name;
      });

      assert.sameMembers(
        names,
        Array.map(BUILT_IN_CONSTRUCTORS, (constructor) => {
          return constructor.name;
        }),
      );
      assert.deepInclude(
        Array.map(reference.policies, ({ events, failMode, name, timeoutMillis }) => {
          return {
            events,
            failMode,
            name,
            timeoutMillis,
          };
        }),
        {
          events: ['Stop', 'UserPromptSubmit'],
          failMode: 'open',
          name: 'keep-awake',
          timeoutMillis: 5000,
        },
      );

      const keepAwake = yield* policyNamed(reference, 'keep-awake');
      const { properties } = yield* decodeObjectSchema(keepAwake.options);

      assert.deepStrictEqual(Record.keys(properties), ['command', 'rearmOnStopBlock']);
    });
  });

  it.effect('lists every preset: the formatters and the permission rules', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.sameMembers(
        Array.map(reference.presets.formatter, (preset) => {
          return preset.name;
        }),
        [...FormatterPresetNameSchema.literals],
      );
      assert.deepInclude(reference.presets.formatter, {
        globs: ['**/*.go'],
        missingHint: 'install Go, which brings gofmt',
        name: 'gofmt',
        run: ['gofmt', '-w', '{file}'],
        whenFile: null,
      });
      assert.deepStrictEqual(
        Array.map(reference.presets.permissions, ({ name }) => {
          return name;
        }),
        Record.keys(PERMISSION_PRESETS),
      );
      assert.deepInclude(reference.presets.permissions, {
        name: 'PUBLISHING',
        rules: PERMISSION_PRESETS.PUBLISHING,
      });
    });
  });

  it.effect('lists every finding shape with what it shows once', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.sameMembers(
        Array.map(reference.findingReaders, ({ name }) => {
          return name;
        }),
        [...FindingReaderNameSchema.literals],
      );
      assert.deepInclude(reference.findingReaders, {
        name: 'tsc',
        shows: 'shows a message once that several places have, with how many more there are',
      });
    });
  });
});
