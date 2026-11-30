import { Context, Effect, Layer, type Option } from 'effect';

import type { TrackerSettings } from '#src/features/tracker/model/tracker-settings.ts';
import type { TrackerPort } from '#src/features/tracker/model/tracker.ts';
import { CommandFailed } from '#src/shared/model/command-failures.ts';

/**
 * The tracker a configuration names, with what `harness-kit tracker` reads beside it.
 */
export interface ConfiguredTracker {
  readonly settings: TrackerSettings;
  readonly tracker: TrackerPort;
}

/**
 * The failure of a configuration that names no tracker, which the configuration cannot do yet: `harness-kit tracker`
 * ends with 2, as for a missing tool, before it asks anything.
 */
const unconfigured = CommandFailed.make({
  exitCode: 2,
  message: 'harness-kit tracker needs a configured tracker, and the harness configuration cannot name one yet. Run the tracker through its adapter (`@studio/harness-kit/github` or `@studio/harness-kit/jira`) until it can.',
});

/**
 * The tracker of the configuration the given `--config` flag names, or the one at the repository root.
 */
const make = Effect.succeed({
  trackerFor: (_flag: Option.Option<string>): Effect.Effect<ConfiguredTracker, CommandFailed> => {
    return Effect.fail(unconfigured);
  },
});

/**
 * Where `harness-kit tracker` gets its tracker and settings: from the configuration `--config` names, or the one at the
 * repository root. The command line provides it at its composition root; a test gives a fake tracker with
 * `TrackerSource.of`.
 */
export class TrackerSource extends Context.Service<TrackerSource>()('@studio/harness-kit/features/tracker/lib/tracker-source/TrackerSource', {
  make,
}) {
  /**
   * The configured tracker.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
