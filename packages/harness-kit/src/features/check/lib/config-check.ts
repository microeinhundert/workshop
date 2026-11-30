import { Array, Console, Effect, Option, pipe, Result } from 'effect';

import { ConfigCheckFailed } from '#src/features/check/model/check-failures.ts';
import type { ConfiguredAdapter } from '#src/features/config/model/config-adapters.ts';
import { driftMessage, settingsOf, type SettingsScope } from '#src/features/settings/lib/settings-sync.ts';
import { hookDrift } from '#src/features/settings/model/hook-settings.ts';
import { callExternal } from '#src/shared/api/external-call.ts';
import { CAPABILITIES_OPERATION } from '#src/shared/model/protocol-message.ts';

/**
 * Asks an adapter for its `capabilities`: prints the operations it supports, or gives the problem when it does not
 * answer.
 */
const askCapabilities = Effect.fn('askCapabilities')(function* (adapter: ConfiguredAdapter) {
  const answered = yield* Effect.result(callExternal(adapter, CAPABILITIES_OPERATION, {}));

  if (Result.isFailure(answered)) {
    return Option.some(`The adapter ${adapter.name} does not answer capabilities: ${answered.failure.message}`);
  }

  yield* Console.log(`The adapter ${adapter.name} supports ${Array.join(answered.success.operations, ', ')}.`);

  return Option.none<string>();
});

/**
 * Checks the configuration `--config` names, or the one of the scope: that it loads and decodes, that each of its
 * adapters answers `capabilities`, and that the scope's settings file holds the hook entries it needs, as
 * `harness-kit settings check` does. Prints what passed; fails with `ConfigCheckFailed`, naming every problem and its
 * fix, when anything did not.
 */
export const checkConfig = Effect.fn('checkConfig')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const { config, current, place, synced } = yield* settingsOf(scope, flag).pipe(
    Effect.catchTag('SettingsConfigBroken', (broken) => {
      return Effect.fail(
        ConfigCheckFailed.make({
          message: broken.message,
        }),
      );
    }),
  );

  yield* Console.log(`${place.configFile} loads, with ${config.policies.length} Policies.`);

  const adapterProblems = yield* Effect.forEach(config.adapters, askCapabilities, {
    concurrency: 'unbounded',
  });

  const drift = hookDrift(current, synced);

  const settingsProblem = Option.liftPredicate(drift, Array.isReadonlyArrayNonEmpty).pipe(
    Option.map((lines) => {
      return driftMessage(place, lines);
    }),
  );

  const problems = pipe(Array.getSomes(adapterProblems), Array.appendAll(Option.toArray(settingsProblem)));

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return yield* ConfigCheckFailed.make({
      message: Array.join(problems, '\n\n'),
    });
  }

  return yield* Console.log(`${place.file} holds the hook entries the configuration needs.`);
});
