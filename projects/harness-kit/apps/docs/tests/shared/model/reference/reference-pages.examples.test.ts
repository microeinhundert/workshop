import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { documentOf } from '@microeinhundert/docs/generators';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { DECIDE_OPERATION } from '@microeinhundert/harness-kit';
import { Array, Effect, FileSystem, Path, pipe, Record, Result, Schema, String } from 'effect';
import { Jsonc } from 'effect/encoding';
import { ChildProcess } from 'effect/process';

import { harnessKitDist, harnessKitReference } from '#src/shared/lib/harness-kit-sources.ts';
import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { exampleValue } from '#src/shared/model/reference/example-value.ts';
import { referencePages } from '#src/shared/model/reference/reference-pages.ts';
import { undescribedProperties } from '#src/shared/model/reference/schema-fit.ts';

/**
 * The pages whose TypeScript examples are whole configurations.
 */
const CONFIGURATION_PAGES = ['reference/configuration.mdx', 'reference/presets.mdx'];

/**
 * Whether a generated page writes configurations: the configuration and presets pages, and every built-in Policy's.
 */
const writesConfiguration = (file: string) => {
  if (Array.contains(CONFIGURATION_PAGES, file)) {
    return true;
  }

  return pipe(file, String.startsWith('reference/policies/')) && pipe(file, String.endsWith('.mdx'));
};

/**
 * A fenced TypeScript code block's code.
 */
const TS_BLOCK = /```ts\n(?<code>[\s\S]*?)\n```/gu;

/**
 * Decodes a parsed `decide` response, as the kit reads one an external Policy prints.
 */
const decodeDecideResponse = Schema.decodeUnknownEffect(DECIDE_OPERATION.response);

/**
 * What `config check` prints for a configuration the kit decodes.
 */
const LOADS = 'loads, with';

/**
 * The code of every TypeScript block of the given pages.
 */
const tsBlocks = (texts: readonly string[]) => {
  return Array.flatMap(texts, (text) => {
    return pipe(
      text,
      String.matchAll(TS_BLOCK),
      Array.fromIterable,
      Array.map((match) => {
        return match.groups?.code ?? '';
      }),
    );
  });
};

/**
 * An example the reference pages write, named, with the JSON Schema it follows.
 */
interface NamedExample {
  readonly name: string;
  readonly schema: Schema.Json;
}

/**
 * Every Schema the reference pages write an example of: each configuration key, each
 * built-in Policy's options, the refusal and each operation's request and response.
 */
const examplesOf = (reference: HarnessKitReference): readonly NamedExample[] => {
  const keys = Array.map(reference.configuration.keys, (key) => {
    return {
      name: `configuration ${key.name}`,
      schema: key.schema,
    };
  });

  const policies = Array.map(reference.policies, (policy) => {
    return {
      name: `policy ${policy.name}`,
      schema: policy.options,
    };
  });

  const messages = Array.flatMap(Record.toEntries(reference.protocol.contracts), ([contract, operations]) => {
    return Array.flatMap(Record.toEntries(operations), ([operation, { request, response }]) => {
      return [
        {
          name: `${contract} ${operation} request`,
          schema: request,
        },
        {
          name: `${contract} ${operation} response`,
          schema: response,
        },
      ];
    });
  });

  return [
    ...keys,
    ...policies,
    {
      name: 'refusal',
      schema: reference.protocol.refusal,
    },
    ...messages,
  ];
};

/**
 * What `config check` prints for one configuration, written into the given folder as `harness.config.ts`.
 */
const configCheck = Effect.fnUntraced(function* (folder: string, code: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const config = path.join(folder, 'harness.config.ts');

  yield* fileSystem.writeFileString(config, code);

  const run = yield* runProcess(
    ChildProcess.make('node', [path.join(dist, 'cli.mjs'), 'config', 'check', '--root', folder, '--config', config], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return String.concat(run.stdout, run.stderr);
});

/**
 * A folder below this package, so that a configuration in it resolves
 * `@microeinhundert/harness-kit`, with the configuration the `extend` example names.
 */
const configFolder = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* fileSystem.makeTempDirectoryScoped({
    directory: path.resolve('.'),
    prefix: '.reference-examples-',
  });

  yield* fileSystem.makeDirectory(path.join(folder, 'central'));
  yield* fileSystem.writeFileString(path.join(folder, 'central', 'harness.config.json'), '{ "policies": [] }');

  return folder;
});

layer(NodeServices.layer)('The examples of the reference pages', (it) => {
  it.effect('are code, none of them a JSON contract', () => {
    return Effect.gen(function* () {
      const reference = yield* harnessKitReference;
      const pages = yield* referencePages(reference);

      const withJson = Array.filterMap(pages, (page) => {
        if (!pipe(page.text, String.includes('```json\n'))) {
          return Result.failVoid;
        }

        return Result.succeed(page.file);
      });

      assert.deepStrictEqual(withJson, []);
    });
  });

  it.effect('describe every property they write in a comment', () => {
    return Effect.gen(function* () {
      const reference = yield* harnessKitReference;
      const examples = examplesOf(reference);

      const undescribed = Array.flatMap(examples, ({ name, schema }) => {
        const document = documentOf(schema);

        return Array.map(undescribedProperties(exampleValue(schema, document), schema, document), (path) => {
          return `${name}: ${path}`;
        });
      });

      assert.isAbove(examples.length, 60);
      assert.deepStrictEqual(undescribed, []);
    });
  });

  it.effect(
    'load as configurations: the kit decodes each configuration the configuration, Policies and presets pages write',
    () => {
      return Effect.gen(function* () {
        const reference = yield* harnessKitReference;
        const pages = yield* referencePages(reference);
        const folder = yield* configFolder;

        const texts = Array.filterMap(pages, (page) => {
          if (!writesConfiguration(page.file)) {
            return Result.failVoid;
          }

          return Result.succeed(page.text);
        });

        // The permission presets of the presets page are arrays of rules, not configurations.
        const blocks = Array.filter(tsBlocks(texts), String.includes('defineConfig'));

        // One at a time: each check writes the configuration it loads to the same file.
        const refused = yield* Effect.filter(
          blocks,
          (code) => {
            return Effect.map(configCheck(folder, code), (output) => {
              return !pipe(output, String.includes(LOADS));
            });
          },
          {
            concurrency: 1,
          },
        );

        assert.isAbove(blocks.length, 20);
        assert.deepStrictEqual(refused, []);
      });
    },
    120_000,
  );

  it.effect('decodes the commented Deny the protocol guide shows, its comments taken out, as a decide response', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const text = yield* fileSystem.readFileString('examples/extending/external-adapter/deny-decision.jsonc');

      const value = yield* Effect.fromResult(Jsonc.parse(text));
      const response = yield* decodeDecideResponse(value);

      assert.deepStrictEqual(response.output.decision._tag, 'Deny');
    });
  });
});
