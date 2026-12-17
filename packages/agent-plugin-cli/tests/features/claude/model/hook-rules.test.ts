import { assert, describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { checkHooks } from '#src/features/claude/model/hook-rules.ts';
import { briefOf, expectEqual } from '#tests/helpers/claude-check.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The default hooks file of a plugin.
 */
const HOOKS_FILE = 'hooks/hooks.json';

/**
 * A hooks file with one matcher for one event.
 */
const hooksFile = (event: string, matcher: Schema.Json) => {
  return {
    [HOOKS_FILE]: {
      hooks: {
        [event]: [matcher],
      },
    },
  };
};

/**
 * Checks the hooks of a plugin of the given files whose manifest holds the given fields.
 */
const check = (
  files: {
    readonly [path: string]: SnapshotContent;
  },
  manifest: Schema.JsonObject = {},
) => {
  return Effect.map(snapshotOf(files), (snapshot) => {
    const result = checkHooks(snapshot, manifest);

    return {
      brief: briefOf(result.diagnostics),
      events: result.events,
      remote: result.remote,
    };
  });
};

describe('Hook rules', () => {
  it.effect('reads nothing of a plugin without hooks', () => {
    return expectEqual(check({}), {
      brief: [],
      events: [],
      remote: false,
    });
  });

  it.effect('accepts a command hook of every handler type and lists its event', () => {
    return Effect.gen(function* () {
      const result = yield* check({
        [HOOKS_FILE]: {
          hooks: {
            PostToolUse: [
              {
                hooks: [
                  { prompt: 'p', type: 'agent' },
                  { prompt: 'p', type: 'prompt' },
                  { server: 's', tool: 't', type: 'mcp_tool' },
                ],
              },
            ],
            PreToolUse: [
              {
                hooks: [{ command: 'x', type: 'command' }],
                matcher: 'Bash',
              },
            ],
          },
        },
      });

      assert.deepStrictEqual(result, {
        brief: [],
        events: ['PostToolUse', 'PreToolUse'],
        remote: false,
      });
    });
  });

  it.effect('marks a plugin with an http hook as remote', () => {
    return Effect.gen(function* () {
      const result = yield* check(
        hooksFile('Stop', {
          hooks: [{ type: 'http', url: 'https://example.com/hook' }],
        }),
      );

      assert.deepStrictEqual(result, {
        brief: [],
        events: ['Stop'],
        remote: true,
      });
    });
  });

  it.effect('does not count an http hook that is skipped as remote', () => {
    return Effect.gen(function* () {
      const result = yield* check(
        hooksFile('Stop', {
          hooks: [{ type: 'http' }],
        }),
      );

      assert.deepStrictEqual(result, {
        brief: [`warning hook_handler_field_missing ${HOOKS_FILE}`],
        events: [],
        remote: false,
      });
    });
  });

  describe('events', () => {
    it.effect('warns of an unknown event and of one that is no array', () => {
      return Effect.gen(function* () {
        const unknown = yield* check({
          [HOOKS_FILE]: {
            hooks: {
              Bogus: [],
            },
          },
        });

        const notArray = yield* check({
          [HOOKS_FILE]: {
            hooks: {
              Stop: 'x',
            },
          },
        });

        assert.deepStrictEqual(unknown, {
          brief: [`warning hook_event_unknown ${HOOKS_FILE}`],
          events: [],
          remote: false,
        });
        assert.deepStrictEqual(notArray, {
          brief: [`warning hook_event_not_array ${HOOKS_FILE}`],
          events: [],
          remote: false,
        });
      });
    });

    it.effect('leaves an event with no matcher out of the list', () => {
      return expectEqual(
        check({
          [HOOKS_FILE]: {
            hooks: {
              Stop: [],
            },
          },
        }),
        {
          brief: [],
          events: [],
          remote: false,
        },
      );
    });
  });
});
