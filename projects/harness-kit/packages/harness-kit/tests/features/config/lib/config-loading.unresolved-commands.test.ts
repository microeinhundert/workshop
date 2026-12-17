import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Function, Option, Path, type Schema } from 'effect';

import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * A configuration of the given fields, with the given `unresolvedCommands` key, or without it when `undefined`.
 */
const configOf = (fields: { readonly [key: string]: Schema.Json }, unresolvedCommands: Schema.Json | undefined) => {
  return Option.match(Option.fromUndefinedOr(unresolvedCommands), {
    onNone: Function.constant(fields),
    onSome: (written) => {
      return {
        ...fields,
        unresolvedCommands: written,
      };
    },
  });
};

/**
 * The `unresolvedCommands` of a repository configuration with the given key that extends a central one with the given
 * key (unset when `undefined`), and the folder both are in.
 */
const chainOf = Effect.fn('chainOf')(function* (central: Schema.Json | undefined, local: Schema.Json | undefined) {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'central/harness.config.json': configOf(
      {
        policies: [],
      },
      central,
    ),
    'repository/harness.config.json': configOf(
      {
        extend: '../central/harness.config.json',
        policies: [],
      },
      local,
    ),
  });

  return {
    load: loadConfig(STAND_IN_CONSTRUCTORS, path.join(root, 'repository', 'harness.config.json')),
    root,
  };
});

layer(NodeServices.layer)('Config loading of unresolvedCommands', (it) => {
  it.effect('asks and logs nothing when no configuration of the chain sets it', () => {
    return Effect.gen(function* () {
      const { load } = yield* chainOf(undefined, undefined);
      const config = yield* Effect.orDie(load);

      assert.deepStrictEqual(config.unresolvedCommands, {
        log: Option.none(),
        mode: 'ask',
      });
    });
  });

  it.effect("inherits the central mode and log, the log resolved against the central configuration's folder", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { load, root } = yield* chainOf(
        {
          log: {
            file: 'logs/unresolved.jsonl',
          },
          mode: 'allow',
        },
        undefined,
      );

      const config = yield* Effect.orDie(load);

      assert.deepStrictEqual(config.unresolvedCommands, {
        log: Option.some(path.join(root, 'central', 'logs', 'unresolved.jsonl')),
        mode: 'allow',
      });
    });
  });

  it.effect('lets an extending configuration ask over allow and add a log', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { load, root } = yield* chainOf(
        {
          mode: 'allow',
        },
        {
          log: {
            file: '.harness/unresolved.jsonl',
          },
          mode: 'ask',
        },
      );

      const config = yield* Effect.orDie(load);

      assert.deepStrictEqual(config.unresolvedCommands, {
        log: Option.some(path.join(root, 'repository', '.harness', 'unresolved.jsonl')),
        mode: 'ask',
      });
    });
  });

  it.effect('refuses an extending configuration that sets allow over a central mode left unset', () => {
    return Effect.gen(function* () {
      const { load } = yield* chainOf(undefined, {
        mode: 'allow',
      });

      const failure = yield* Effect.flip(load);

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, '`unresolvedCommands.mode: allow`');
    });
  });

  it.effect("refuses an extending configuration that moves the central configuration's log", () => {
    return Effect.gen(function* () {
      const { load } = yield* chainOf(
        {
          log: {
            file: 'unresolved.jsonl',
          },
        },
        {
          log: {
            file: 'elsewhere.jsonl',
          },
        },
      );

      const failure = yield* Effect.flip(load);

      assert.strictEqual(failure._tag, 'ConfigLoosened');
      assert.include(failure.message, 'moves the log of unresolved commands');
    });
  });
});
