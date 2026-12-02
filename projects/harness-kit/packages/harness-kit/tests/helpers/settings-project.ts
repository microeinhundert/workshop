import { unindent } from '@microeinhundert/effect-kit';
import { readJson } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { SettingsFileSchema } from '#src/features/settings/model/hook-settings.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';

/**
 * A configuration with a Policy on Bash before a tool call and one on every stop; with the kit's own Policy on edits
 * after a tool call, a hook runs for three events.
 */
export const GUARD_CONFIG = unindent`
  import { DecisionSchema, defineConfig } from '@microeinhundert/harness-kit';
  import { Duration, Effect } from '@microeinhundert/harness-kit/effect';

  const allow = () => Effect.succeed(DecisionSchema.cases.Allow.make({}));

  export default defineConfig({
    policies: [
      { events: ['PreToolUse'], failMode: 'closed', id: 'guard', run: allow, timeout: Duration.seconds(1), tools: ['Bash'] },
      { events: ['Stop'], failMode: 'open', id: 'stop-check', run: allow, timeout: Duration.seconds(1) },
    ],
  });
`;

/**
 * The command line run as a hook of the project in the given folder, on the given arguments.
 */
export const harnessKitIn = (root: string, args: readonly string[]) => {
  return runHarnessKit(args, Effect.succeed('')).pipe(inProject(root));
};

/**
 * What the failed command line printed to standard error.
 */
export const failureMessage = Effect.fn('failureMessage')(function* <Failure, Requirements>(run: Effect.Effect<void, Failure, Requirements>) {
  yield* Effect.flip(run);

  const lines = yield* TestConsole.errorLines;

  return globalThis.String(lines);
});

/**
 * Reads a settings file's JSON.
 */
const decodeSettings = Schema.decodeUnknownEffect(SettingsFileSchema);

/**
 * The settings a file below the given folder holds.
 */
export const settingsIn = Effect.fn('settingsIn')(function* (root: string, file: string) {
  const json = yield* readJson(root, file);

  return yield* decodeSettings(json);
});

/**
 * The entries of each event a settings file holds.
 */
export const hooksIn = Effect.fn('hooksIn')(function* (root: string, file: string) {
  const settings = yield* settingsIn(root, file);

  return settings.hooks ?? {};
});
