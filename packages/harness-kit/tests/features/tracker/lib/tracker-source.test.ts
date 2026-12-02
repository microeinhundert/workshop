import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option } from 'effect';

import { TrackerSource } from '#src/features/tracker/lib/tracker-source.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { fixtureExecutable } from '#tests/helpers/fixture-executables.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A tracker executable that counts 7 issues for any query.
 */
const COUNTING_TRACKER = `cat > /dev/null; case "$1" in capabilities) printf '{"protocol":1,"output":{"operations":["capabilities","count"],"key_pattern":"T-[0-9]+","issue_url_template":"https://t.example/{key}","mcp_write_tools":[],"cli_write_patterns":[],"create_patterns":[]}}' ;; count) printf '{"protocol":1,"output":{"count":7}}' ;; esac`;

layer(SESSION_STATE_LAYER)('Tracker source', (it) => {
  it.effect('gives the tracker the configuration names, an executable here, with the configuration’s tracker settings', () => {
    return Effect.gen(function* () {
      const tracker = yield* fixtureExecutable(COUNTING_TRACKER);

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          adapters: {
            tracker: {
              executable: tracker.executable,
            },
          },
          policies: [],
          tracker: {
            dedupeWindowMinutes: 15,
            titleRule: {
              emojiPrefixMaxWords: 6,
            },
          },
        },
      });

      const source = yield* TrackerSource.make;
      const configured = yield* source.trackerFor(Option.none()).pipe(inProject(root));

      const counted = yield* configured.tracker.count({
        query: 'is:open',
      });

      assert.deepStrictEqual(
        [counted.count, configured.settings],
        [
          7,
          {
            dedupeWindowMinutes: 15,
            titleRule: {
              emojiPrefixMaxWords: 6,
            },
          },
        ],
      );
    });
  });

  it.effect('fails with exit 2, naming the error and its fix, for a configuration that cannot be used', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const source = yield* TrackerSource.make;
      const failure = yield* source.trackerFor(Option.none()).pipe(inProject(root), Effect.flip);

      assert.strictEqual(failure.exitCode, 2);
      assert.include(failure.message, 'No harness configuration was found');
      assert.include(failure.message, '\nFix: ');
    });
  });
});
