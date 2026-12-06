import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printedBy } from '@microeinhundert/test-kit/features/logs/lib/console-output.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Option, Predicate, Ref } from 'effect';
import { Command } from 'effect/cli';

import { configFlag, rootFlag } from '#src/app/cli/config-flags.ts';
import { DEMO_TOOL } from '#tests/helpers/demo-tool.ts';

/**
 * The demo tool's `--config`, made once as a tool makes it.
 */
const DemoConfigFlag = configFlag(DEMO_TOOL);

/**
 * What one run of the demo command read from its flags.
 */
interface ReadFlags {
  readonly config: Option.Option<string>;
  readonly root: Option.Option<string>;
}

/**
 * Runs a demo command with `--config` as a global flag and `--root` on the given arguments, and returns what it read.
 */
const readFlags = Effect.fn('readFlags')(function* (args: readonly string[]) {
  const read = yield* Ref.make<Option.Option<ReadFlags>>(Option.none());

  const check = Command.make(
    'check',
    {
      root: rootFlag('The folder to check'),
    },
    ({ root }) => {
      return Effect.flatMap(DemoConfigFlag, (config) => {
        return Ref.set(
          read,
          Option.some({
            config,
            root,
          }),
        );
      });
    },
  );

  const demo = Command.make('demo-kit').pipe(Command.withSubcommands([check]), Command.withGlobalFlags([DemoConfigFlag]));

  yield* Command.runWith(demo, {
    version: '0.0.0',
  })(args);

  return yield* Ref.get(read);
});

layer(NodeServices.layer)('Config flags', (it) => {
  it.effect('reads --config and an existing --root folder', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const read = yield* readFlags(['--config', 'other.config.ts', 'check', '--root', root]);

      assert.deepStrictEqual(
        read,
        Option.some({
          config: Option.some('other.config.ts'),
          root: Option.some(root),
        }),
      );
    });
  });

  it.effect('reads neither when neither is given', () => {
    return Effect.gen(function* () {
      const read = yield* readFlags(['check']);

      assert.deepStrictEqual(
        read,
        Option.some({
          config: Option.none(),
          root: Option.none(),
        }),
      );
    });
  });

  it.effect('refuses a --root folder that does not exist', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const refusal = yield* Effect.flip(readFlags(['check', '--root', `${root}/missing`]));

      const invalid = Predicate.isTagged(refusal, 'ShowHelp')
        ? Array.map(refusal.errors, (error) => {
            return [error._tag, Predicate.hasProperty(error, 'option') ? error.option : undefined];
          })
        : [];

      assert.deepStrictEqual(invalid, [['InvalidValue', 'root']]);
    });
  });

  it.effect("describes --config by the tool's configuration and its files", () => {
    return Effect.gen(function* () {
      const printed = yield* printedBy(readFlags(['--help']));
      const help = Array.join(Array.map(printed.logLines, globalThis.String), '\n');

      assert.include(help, 'The demo configuration to use instead of demo.config.ts or demo.config.json at the repository root');
    });
  });
});
