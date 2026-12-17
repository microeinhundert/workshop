import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, type Schema } from 'effect';

import { declaredPaths } from '#src/features/claude/model/component-paths.ts';
import { messagesOf } from '#tests/helpers/check-snapshot.ts';
import { briefOf, CLAUDE_MANIFEST, expectEqual } from '#tests/helpers/claude-check.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The paths and problems of a `commands` field over a plugin with a commands folder and a file.
 */
const declared = (fields: Schema.JsonObject) => {
  return Effect.map(
    snapshotOf({
      'commands/a.md': 'a',
      'extra.md': 'b',
    }),
    (snapshot) => {
      const result = declaredPaths(snapshot, fields, 'commands');

      return {
        brief: briefOf(result.diagnostics),
        labels: Array.map(result.paths, (path) => {
          return `${path.label}=${path.entry.path}`;
        }),
      };
    },
  );
};

describe('Declared component paths', () => {
  it.effect('reads a single path and a list of paths with the label each is reported under', () => {
    return Effect.gen(function* () {
      yield* expectEqual(
        declared({
          commands: './extra.md',
        }),
        {
          brief: [],
          labels: ['commands=extra.md'],
        },
      );
      yield* expectEqual(
        declared({
          commands: ['./commands', './extra.md'],
        }),
        {
          brief: [],
          labels: ['commands[0]=commands', 'commands[1]=extra.md'],
        },
      );
    });
  });

  it.effect('reads nothing of a field that is absent, inline or of the wrong type', () => {
    return Effect.gen(function* () {
      const nothing = {
        brief: [],
        labels: [],
      };

      yield* expectEqual(declared({}), nothing);
      yield* expectEqual(
        declared({
          commands: {
            alpha: 1,
          },
        }),
        nothing,
      );
      yield* expectEqual(
        declared({
          commands: 1,
        }),
        nothing,
      );
      yield* expectEqual(
        declared({
          commands: [1, {}],
        }),
        nothing,
      );
    });
  });

  it.effect('refuses a path without ./, with a .. segment or that the plugin does not hold', () => {
    return Effect.gen(function* () {
      yield* expectEqual(
        declared({
          commands: 'commands',
        }),
        {
          brief: [`error component_path_missing_root_prefix ${CLAUDE_MANIFEST}`],
          labels: [],
        },
      );
      yield* expectEqual(
        declared({
          commands: './../x',
        }),
        {
          brief: [`error component_path_outside_plugin ${CLAUDE_MANIFEST}`],
          labels: [],
        },
      );
      yield* expectEqual(
        declared({
          commands: './commands/../../x',
        }),
        {
          brief: [`error component_path_outside_plugin ${CLAUDE_MANIFEST}`],
          labels: [],
        },
      );
      yield* expectEqual(
        declared({
          commands: './nope',
        }),
        {
          brief: [`error component_path_not_found ${CLAUDE_MANIFEST}`],
          labels: [],
        },
      );
    });
  });

  it.effect('keeps the valid paths of a list beside the problems of the others', () => {
    return Effect.gen(function* () {
      const result = yield* declared({
        commands: ['./extra.md', './nope', 'bare'],
      });

      assert.deepStrictEqual(result, {
        brief: [`error component_path_not_found ${CLAUDE_MANIFEST}`, `error component_path_missing_root_prefix ${CLAUDE_MANIFEST}`],
        labels: ['commands[0]=extra.md'],
      });
    });
  });

  it.effect('names the label in the message', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({});

      const messages = messagesOf(
        declaredPaths(
          snapshot,
          {
            commands: ['./x'],
          },
          'commands',
        ).diagnostics,
      );

      assert.deepStrictEqual(messages, ['commands[0] names a path the plugin does not hold: ./x']);
    });
  });
});
