import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { expectEqual } from '#tests/helpers/claude-check.ts';
import { check, HOOKS_FILE, hooksFile } from '#tests/helpers/claude-hooks.ts';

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
