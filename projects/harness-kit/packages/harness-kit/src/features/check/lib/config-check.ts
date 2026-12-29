import { Array, Console, Context, Effect, Function, Layer, Match, Option, pipe } from 'effect';

import { ConfigCheckFailed } from '#src/features/check/model/check-failures.ts';
import { adapterLayer } from '#src/features/config/lib/adapter-layers.ts';
import { type BuiltInAdapter, type ConfiguredAdapter, type ExternalAdapter, FORGE_ADAPTER, TRACKER_ADAPTER } from '#src/features/config/model/config-adapters.ts';
import { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';
import { hookedConfigPlace, ownConfigPlace, type SettingsPlace, type SettingsScope } from '#src/features/settings/lib/settings-place.ts';
import { checkedDrift, printProjectOnly } from '#src/features/settings/lib/settings-sync-policies.ts';
import { driftMessage, settingsOf } from '#src/features/settings/lib/settings-sync.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { callExternal } from '#src/shared/api/external-call.ts';
import { shownName } from '#src/shared/model/printed-text.ts';
import { CAPABILITIES_OPERATION } from '#src/shared/model/protocol-message.ts';

/**
 * What checking an adapter reads: its `capabilities` and the account it is signed in as.
 */
type ProbedPort = Pick<ForgePort, 'capabilities' | 'whoami'>;

/**
 * The ports the configured forge and tracker adapters answer.
 */
interface AdapterPorts {
  /**
   * The port the configured forge adapter answers.
   */
  readonly forge: ProbedPort;
  /**
   * The port the configured tracker adapter answers.
   */
  readonly tracker: ProbedPort;
}

/**
 * The port the adapter of the given name answers, when it is the forge's or the tracker's.
 */
const portNamed = (ports: AdapterPorts, name: string) => {
  return Match.value(name).pipe(
    Match.when(FORGE_ADAPTER, () => {
      return Option.some(ports.forge);
    }),
    Match.when(TRACKER_ADAPTER, () => {
      return Option.some(ports.tracker);
    }),
    Match.orElse(() => {
      return Option.none<ProbedPort>();
    }),
  );
};

/**
 * What an adapter's capabilities say it supports.
 */
const supports = (capabilities: { readonly operations: readonly string[] }) => {
  return `supports ${Array.join(capabilities.operations, ', ')}`;
};

/**
 * What an executable adapter answers when it is checked: the operations its
 * `capabilities` list, read as the forge's or the tracker's when it is one of them.
 */
const probeExternal = (adapter: ExternalAdapter, port: Option.Option<ProbedPort>) => {
  return Option.match(port, {
    onNone: () => {
      return Effect.map(callExternal(adapter, CAPABILITIES_OPERATION, {}), supports);
    },
    onSome: (named) => {
      return Effect.map(named.capabilities({}), supports);
    },
  });
};

/**
 * What one of the kit's own adapters answers when it is checked: the operations its `capabilities` list and, since it
 * runs no executable that could be missing, the account it is signed in as (`whoami`), which proves its credentials.
 */
const probeBuiltIn = (adapter: BuiltInAdapter, port: ProbedPort) => {
  return Effect.map(
    Effect.all([port.capabilities({}), port.whoami({})], {
      concurrency: 1,
    }),
    ([capabilities, person]) => {
      return `(${adapter.use}) ${supports(capabilities)}, signed in as ${shownName(person.name)}`;
    },
  );
};

/**
 * What an adapter answers when it is checked.
 */
const probeAdapter = (adapter: ConfiguredAdapter, ports: AdapterPorts) => {
  const port = portNamed(ports, adapter.name);

  return Match.value(adapter).pipe(
    Match.tag('External', (external) => {
      return probeExternal(external, port);
    }),
    Match.tag('BuiltIn', (builtIn) => {
      return probeBuiltIn(builtIn, Option.getOrElse(port, Function.constant(ports.tracker)));
    }),
    Match.exhaustive,
  );
};

/**
 * Asks an adapter for its `capabilities` (and one of the kit's own for its account too):
 * gives the line that says what it answered, or the problem when it does not answer.
 */
const askCapabilities = (adapter: ConfiguredAdapter, ports: AdapterPorts) => {
  return probeAdapter(adapter, ports).pipe(
    Effect.mapBoth({
      onFailure: ({ message }) => {
        return `The adapter ${adapter.name} does not answer: ${message}`;
      },
      onSuccess: (answer) => {
        return `The adapter ${adapter.name} ${answer}.`;
      },
    }),
    Effect.result,
  );
};

/**
 * Checks every configured adapter at once, the forge and the tracker through the ports
 * the configuration's Policies read: prints what each answered, in the configuration's
 * order whichever answers first, and gives the problem of each one that does not answer.
 */
const adapterProblems = Effect.fn('adapterProblems')(function* (adapters: readonly ConfiguredAdapter[]) {
  const context = yield* Layer.build(adapterLayer(adapters));

  const ports: AdapterPorts = {
    forge: Context.get(context, Forge),
    tracker: Context.get(context, Tracker),
  };

  const answers = yield* Effect.forEach(
    adapters,
    (adapter) => {
      return askCapabilities(adapter, ports);
    },
    {
      concurrency: 'unbounded',
    },
  );

  yield* Effect.forEach(
    Array.getSuccesses(answers),
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return Array.getFailures(answers);
}, Effect.scoped);

/**
 * Prints that the configuration loads with its number of Policies, where it counts
 * as lying when that is not its own path, then the note of each key it sets that
 * its place cannot hold (a plugin's permission rules, sandbox and sync entries).
 */
const printLoaded = Effect.fnUntraced(function* ({ configFile, configPlace }: SettingsPlace, count: number, projectOnly: readonly string[]) {
  yield* Console.log(`${shownName(configFile)} loads, with ${count} ${count === 1 ? 'Policy' : 'Policies'}.`);

  if (configFile !== configPlace.path) {
    yield* Console.log(`${shownName(configFile)} is checked as if it were at ${shownName(configPlace.path)}, in place of the configuration the hooks run.`);
  }

  yield* printProjectOnly(projectOnly);
});

/**
 * Checks the configuration `--config` names, or the one of the scope: that it loads and decodes, that each of its
 * adapters answers `capabilities`, and that the scope's settings file holds the hook entries and permission rules it
 * needs, as `harness-kit settings check` does. A configuration `--config` names is checked as if it lay in the place of
 * the one the settings' hooks run (`hookedConfigPlace`), so a proposed one passes or fails by what it holds, wherever
 * it lies. Prints what passed; fails with `ConfigCheckFailed`, naming every problem and its fix, when anything did not.
 */
export const checkConfig = Effect.fn('checkConfig')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const { config, current, place, projectOnly, synced } = yield* settingsOf(scope, flag, Option.isSome(flag) ? hookedConfigPlace : ownConfigPlace).pipe(
    Effect.catchTag('SettingsConfigBroken', (broken) => {
      return Effect.fail(
        ConfigCheckFailed.make({
          message: broken.message,
        }),
      );
    }),
  );

  yield* printLoaded(place, config.policies.length, projectOnly);

  const unanswered = yield* adapterProblems(config.adapters);

  const drift = yield* checkedDrift(place, current, synced);

  const settingsProblem = Option.liftPredicate(drift, Array.isReadonlyArrayNonEmpty).pipe(
    Option.map((lines) => {
      return driftMessage(place, lines);
    }),
  );

  const problems = pipe(unanswered, Array.appendAll(Option.toArray(settingsProblem)));

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return yield* ConfigCheckFailed.make({
      message: Array.join(problems, '\n\n'),
    });
  }

  return yield* Console.log(`${shownName(place.file)} holds the hook entries and permission rules the configuration needs.`);
});
