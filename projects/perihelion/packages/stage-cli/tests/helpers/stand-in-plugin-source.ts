import { existsWhenReadable } from '@microeinhundert/effect-kit';
import { printing, type ProcessAnswer } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Function, MutableRef, Option, Path } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';

import { fetchPlugin } from '#src/features/plugin/lib/fetch-plugin.ts';
import type { PluginPin } from '#src/features/plugin/model/plugin-pin.ts';
import { linesOf, withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * What the stand-in archive holds: no zip, since a scripted program unpacks it.
 */
export const ARCHIVE_TEXT = 'an archive of the plugin';

/**
 * An invented plugin whose archive is the stand-in one, its hash taken with `shasum`.
 */
export const LANTERN: PluginPin = {
  address: 'https://plugin.invalid/lantern.zip',
  entries: ['Lantern.uplugin', 'Source/*'],
  name: 'Lantern',
  patch: Option.some('tooling/lantern/lantern.patch'),
  sha256: '5e90ab3b3038b537fad9c2d794af9cf8894874fb6f6a4c1b0b26efc7b805f35d',
  size: ARCHIVE_TEXT.length,
  version: '2.1.0',
};

/**
 * How long the source may stay silent before the command gives up.
 */
export const PATIENCE = Duration.seconds(30);

/**
 * The folder the plugin arrives in, below the project.
 */
export const ARRIVAL = 'Intermediate/LanternPlugin';

/**
 * The patch every project of these tests holds.
 */
export const PATCH = {
  'tooling/lantern/lantern.patch': 'the patch',
};

/**
 * What a run is given instead of the network and the programs of the Mac.
 */
interface Script {
  readonly answer: () => Response;
  readonly pin: PluginPin;
  readonly processes: (line: string) => ProcessAnswer;
}

/**
 * The invented plugin, a source that sends its archive, and programs that all pass.
 */
const PASSING: Script = {
  answer: () => {
    return new Response(ARCHIVE_TEXT);
  },
  pin: LANTERN,
  processes: Function.constant(printing('')),
};

/**
 * Fetches a plugin into a project with the scripted source and programs:
 * how it ended, the command lines it started and the addresses it asked.
 */
export const fetched = Effect.fnUntraced(function* (root: string, script: Partial<Script> = {}) {
  const { answer, pin, processes } = {
    ...PASSING,
    ...script,
  };

  const asked = MutableRef.make<readonly string[]>([]);

  const httpClient = HttpClient.make((request, url) => {
    MutableRef.update(asked, Array.append(url.href));

    return Effect.sync(() => {
      return HttpClientResponse.fromWeb(request, answer());
    });
  });

  const run = yield* withScriptedProcesses(fetchPlugin(pin).pipe(inStage(root), Effect.provideService(HttpClient.HttpClient, httpClient)), processes);

  return {
    asked: MutableRef.get(asked),
    lines: linesOf(run.processes),
    result: run.result,
  };
});

/**
 * The failure a fetch with the scripted source and programs ends with.
 */
export const refused = Effect.fnUntraced(function* (root: string, script: Partial<Script>) {
  const run = yield* fetched(root, script);
  const failure = yield* Effect.flip(Effect.fromResult(run.result));

  return {
    ...run,
    failure,
  };
});

/**
 * What a project holds after a run: the plugin, the file `left` an earlier plugin had, and the folder it arrives in.
 */
export const heldBy = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.all(
    {
      arrival: existsWhenReadable(fileSystem.exists(path.join(root, ARRIVAL))),
      earlier: existsWhenReadable(fileSystem.exists(path.join(root, 'Plugins/Lantern/left'))),
      plugin: existsWhenReadable(fileSystem.exists(path.join(root, 'Plugins/Lantern'))),
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * A project that holds nothing of the plugin.
 */
export const NOTHING_HELD = {
  arrival: false,
  earlier: false,
  plugin: false,
};

/**
 * A project that holds the plugin just fetched.
 */
export const PLUGIN_HELD = {
  arrival: false,
  earlier: false,
  plugin: true,
};
