import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Option, Path, Schema } from 'effect';

import { configModule } from '#src/features/config/api/config-module.ts';
import { loadChain } from '#src/features/config/lib/config-chain.ts';
import { mergeEntries, overriddenEntries, requireUniqueIds } from '#src/features/config/model/config-entries.ts';
import { ConfigInvalid, ConfigLoosened } from '#src/features/config/model/config-failures.ts';
import { invalidConfig, loosenedConfig } from '#src/features/config/model/config-file.ts';
import { DEMO_TOOL } from '#tests/helpers/demo-tool.ts';

/**
 * One rule of the demo tool's configuration.
 */
const DemoRuleSchema = Schema.Struct({
  id: Schema.String,
  level: Schema.Finite,
});

/**
 * The demo tool's configuration: its rules, and the configuration it extends.
 */
const DemoConfigSchema = Schema.Struct({
  extend: Schema.optionalKey(Schema.String),
  rules: Schema.Array(DemoRuleSchema),
});

/**
 * A rule of the demo tool.
 */
type DemoRule = typeof DemoRuleSchema.Type;

/**
 * The demo tool's chain: a file's rules each listed once, and a file that extends another may only raise a rule's
 * level.
 */
const demoChain = loadChain<typeof DemoConfigSchema.Type, readonly DemoRule[], readonly DemoRule[], ConfigInvalid | ConfigLoosened, never>(DEMO_TOOL, {
  extend: (file, { central, local }) => {
    const loosenings = Array.flatMap(overriddenEntries(central, local), (pair) => {
      if (pair.local.level < pair.central.level) {
        return [`rule ${pair.central.id} lowers its level`];
      }

      return [];
    });

    if (Array.isReadonlyArrayNonEmpty(loosenings)) {
      return Effect.fail(loosenedConfig(DEMO_TOOL, file, loosenings));
    }

    return Effect.succeed(mergeEntries(central, local));
  },
  extendOf: (config) => {
    return Option.fromUndefinedOr(config.extend);
  },
  own: (file, config) => {
    return Effect.fromResult(
      requireUniqueIds(config.rules, (id) => {
        return `the rule ${id} is listed twice`;
      }),
    ).pipe(
      Effect.mapError((problem) => {
        return invalidConfig(DEMO_TOOL, file, problem);
      }),
    );
  },
  read: configModule(DEMO_TOOL, DemoConfigSchema),
  root: (_file, local): readonly DemoRule[] => {
    return local;
  },
});

layer(NodeServices.layer)('Config chain', (it) => {
  it.effect('loads a file that extends none as the root of its chain', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'demo.config.json': {
          rules: [{ id: 'one', level: 1 }],
        },
      });

      const rules = yield* demoChain(path.join(root, 'demo.config.json'));

      assert.deepStrictEqual(rules, [{ id: 'one', level: 1 }]);
    });
  });

  it.effect('applies a file on the configuration it extends, resolved from its folder, merging entries by id', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'central/demo.config.json': {
          rules: [
            { id: 'one', level: 1 },
            { id: 'two', level: 1 },
          ],
        },
        'local/demo.config.json': {
          extend: '../central/demo.config.json',
          rules: [
            { id: 'three', level: 1 },
            { id: 'two', level: 2 },
          ],
        },
      });

      const rules = yield* demoChain(path.join(root, 'local', 'demo.config.json'));

      assert.deepStrictEqual(rules, [
        { id: 'one', level: 1 },
        { id: 'two', level: 2 },
        { id: 'three', level: 1 },
      ]);
    });
  });

  it.effect('refuses a file that loosens the configuration it extends, naming every file of the chain', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'central.json': {
          rules: [{ id: 'one', level: 2 }],
        },
        'demo.config.json': {
          extend: './central.json',
          rules: [{ id: 'one', level: 1 }],
        },
      });

      const local = path.join(root, 'demo.config.json');

      const failure = yield* demoChain(local).pipe(Effect.flip);

      deepStrictEqual(
        failure,
        ConfigLoosened.make({
          files: [local],
          fix: `Remove those changes from ${local}: a configuration that extends another one may only add rules and narrow their allows. Loosen a rule in the extended configuration itself.`,
          message: `The demo configuration ${local} loosens the configuration it extends: rule one lowers its level.`,
        }),
      );
    });
  });

  it.effect('refuses an extend chain that comes back to a file it holds', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'a.json': {
          extend: './b.json',
          rules: [],
        },
        'b.json': {
          extend: './a.json',
          rules: [],
        },
      });

      const first = path.join(root, 'a.json');
      const second = path.join(root, 'b.json');

      const failure = yield* demoChain(first).pipe(Effect.flip);

      deepStrictEqual(
        failure,
        ConfigInvalid.make({
          files: [first, second, first],
          fix: `Correct ${first}, then run \`demo-kit config check\` until it passes.`,
          message: `The demo configuration ${first} is invalid: its \`extend\` chain comes back to itself (${first} → ${second} → ${first}).`,
        }),
      );
    });
  });

  it.effect('fails with what a file of the chain cannot pass of its own, carrying the files so far', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'central.json': {
          rules: [
            { id: 'one', level: 1 },
            { id: 'one', level: 2 },
          ],
        },
        'demo.config.json': {
          extend: './central.json',
          rules: [],
        },
      });

      const failure = yield* demoChain(path.join(root, 'demo.config.json')).pipe(Effect.flip);

      assert.deepStrictEqual([failure._tag, failure.files], ['ConfigInvalid', [path.join(root, 'demo.config.json'), path.join(root, 'central.json')]]);
      assert.include(failure.message, 'is invalid: the rule one is listed twice.');
    });
  });
});
