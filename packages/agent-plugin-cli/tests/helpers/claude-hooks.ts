import { Effect, type Schema } from 'effect';

import { checkHooks } from '#src/features/claude/model/hook-rules.ts';
import { briefOf } from '#tests/helpers/claude-check.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The default hooks file of a plugin.
 */
export const HOOKS_FILE = 'hooks/hooks.json';

/**
 * A hooks file with one matcher for one event.
 */
export const hooksFile = (event: string, matcher: Schema.Json) => {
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
export const check = (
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
