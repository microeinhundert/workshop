import { assert, describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { checkHooks } from '#src/features/claude/model/hook-rules.ts';
import { briefOf, CLAUDE_MANIFEST, expectEqual } from '#tests/helpers/claude-check.ts';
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

describe('Hook rules (hooks files)', () => {
  describe('the hooks file', () => {
    it.effect('requires hooks or modules', () => {
      return Effect.gen(function* () {
        const result = yield* check({
          [HOOKS_FILE]: {},
        });

        assert.deepStrictEqual(result.brief, [`error hooks_root_missing ${HOOKS_FILE}`]);
        yield* expectEqual(
          check({
            [HOOKS_FILE]: {
              modules: [],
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

    it.effect('requires hooks to be an object', () => {
      return Effect.gen(function* () {
        const result = yield* check({
          [HOOKS_FILE]: {
            hooks: [],
          },
        });

        assert.deepStrictEqual(result.brief, [`error hooks_wrong_type ${HOOKS_FILE}`]);
      });
    });

    it.effect('reports a file that is malformed under the hooks codes', () => {
      return Effect.gen(function* () {
        const result = yield* check({
          [HOOKS_FILE]: '{',
        });

        assert.deepStrictEqual(result.brief, [`error hooks_json_malformed ${HOOKS_FILE}`]);
      });
    });
  });

  describe('hooks the manifest declares', () => {
    it.effect('reads inline hooks as events without a wrapper', () => {
      return Effect.gen(function* () {
        const result = yield* check(
          {},
          {
            hooks: {
              Bogus: [],
              SessionStart: [
                {
                  hooks: [{ command: 'x', type: 'command' }],
                },
              ],
            },
          },
        );

        assert.deepStrictEqual(result, {
          brief: [`warning hook_event_unknown ${CLAUDE_MANIFEST}`],
          events: ['SessionStart'],
          remote: false,
        });
      });
    });

    it.effect('reads a declared hooks file and lists an event of two sources once', () => {
      return Effect.gen(function* () {
        const handler = {
          hooks: [{ command: 'x', type: 'command' }],
        };

        const result = yield* check(
          {
            'more.json': {
              hooks: {
                Stop: [handler],
              },
            },
            ...hooksFile('Stop', handler),
          },
          {
            hooks: './more.json',
          },
        );

        assert.deepStrictEqual(result, {
          brief: [],
          events: ['Stop'],
          remote: false,
        });
      });
    });

    it.effect('reports a declared path that is no JSON file', () => {
      return Effect.gen(function* () {
        const result = yield* check(
          {
            'more.md': 'x',
          },
          {
            hooks: './more.md',
          },
        );

        assert.deepStrictEqual(result.brief, [`error hooks_path_not_json ${CLAUDE_MANIFEST}`]);
      });
    });
  });
});
