import { ownProcessId, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Deferred, Duration, Effect, Function, type Option, type PlatformError, Ref, Schedule, Stream, String } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';
import { ChildProcess } from 'effect/process';

import { entryFile, type OwnedEntryLocation, recordedLines } from '#src/features/site/api/dev-server-recording.ts';
import { forgetDevServerOnClose, OVERLAY_CONFIG, reapLeftoverDevServers } from '#src/features/site/api/dev-server-registry.ts';
import { type FreePortFailure, siteOrigin } from '#src/features/site/api/free-port.ts';
import { PORT_TAKEN_TEXT, retryingTakenPort } from '#src/features/site/api/taken-port-retry.ts';
import { siteEnvironment, type SiteEnvironmentOptions, TEST_MIGRATION_TOKEN } from '#src/features/site/model/site-environment.ts';
import { packagePath, sitePath } from '#src/shared/lib/package-paths.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';
import { VP } from '#src/shared/model/vite-plus.ts';

/**
 * The folder of this package where each run records the process groups of its dev servers, for the next run to reap
 * those of a run that was killed.
 */
const REGISTRY_DIRECTORY = '.dev-servers';

/**
 * How long the dev server may take to answer its first request.
 */
const STARTUP_LIMIT = Duration.seconds(90);

/**
 * How long the check that the port is free waits for an answer; a connection held longer means the port is taken.
 */
const PORT_CHECK_LIMIT = Duration.seconds(5);

/**
 * How long a stopped dev server may take to let go of its port.
 */
const RELEASE_LIMIT = Duration.seconds(15);

/**
 * Pause between two readiness probes.
 */
const PROBE_INTERVAL = Duration.millis(250);

/**
 * Lines of the dev server's output kept for a start failure.
 */
const OUTPUT_TAIL_LINES = 40;

/**
 * How long the migration of the dev server's database is asked for again while the route refuses or cannot be reached:
 * a dev server that answered its first request can still be loading its Worker, or reloading it for the dependencies it
 * optimized, and a request that meets that fails without the database being at fault.
 */
const MIGRATION_LIMIT = Duration.seconds(60);

/**
 * What a dev server is started with: the port it listens on and the environment its Site runs with (whether it runs
 * the Effect UI DevTools, whether its clock is fixed and the stand-in its Worker reaches).
 */
interface SiteDevServerOptions extends SiteEnvironmentOptions {
  readonly port: number;
  /**
   * Set when the port was picked, not chosen: yields another free port for a start whose port another process took in
   * between.
   */
  readonly repick: Option.Option<Effect.Effect<number, FreePortFailure>>;
}

/**
 * The Site's `vp dev` with the overlay configuration, run in the Site package with the browser-testing environment. The
 * spawner runs it as a process group, so stopping it also stops its workerd; `recordedLines` records the group in the
 * registry when it spawns it, so a run killed without a chance to stop it leaves the means for the next run to do so.
 */
const devCommand = Effect.fnUntraced(function* ({ port, repick: _repick, ...environment }: SiteDevServerOptions) {
  const overlay = yield* packagePath(OVERLAY_CONFIG);
  const cwd = yield* sitePath('.');

  const dev = ['dev', '--config', overlay, '--configLoader', 'native', '--port', `${port}`, '--strictPort'];

  return ChildProcess.make(VP, dev, {
    cwd,
    env: siteEnvironment(environment),
    extendEnv: true,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });
});

/**
 * What starts the dev server: its command and the entry its group is recorded in.
 */
interface DevServerRun {
  readonly command: ChildProcess.StandardCommand;
  readonly entry: OwnedEntryLocation;
}

/**
 * Runs the dev server, keeping the last lines it printed, and completes `ended` when it is gone: its output closed, or
 * it could not be run. `recordedLines` owns the process, records its group when it starts and reads its standard output
 * and standard error to their end, and stops the process when the scope of the caller closes.
 */
const runServer = Effect.fnUntraced(function* (server: DevServerRun, output: Ref.Ref<readonly string[]>, ended: Deferred.Deferred<void, PlatformError.PlatformError>) {
  yield* recordedLines(server.entry, server.command).pipe(
    Stream.runForEach((line) => {
      return Ref.update(output, (lines) => {
        return Array.takeRight([...lines, line], OUTPUT_TAIL_LINES);
      });
    }),
    Effect.onExit((exit) => {
      return Deferred.done(ended, exit);
    }),
    Effect.ignore,
  );
});

/**
 * Fails for the given reason, with the dev server's last output below it in the message: a test report prints the
 * message and the stack of a failure, not its `output`, and the command line prints the message and the output, so the
 * output is carried once, in the message.
 */
export const startFailed = Effect.fnUntraced(function* (output: Ref.Ref<readonly string[]>, reason: string) {
  const lines = yield* Ref.get(output);
  const written = String.trim(Array.join(lines, '\n'));
  const message = `The Site's dev server did not start: ${reason}.`;

  return yield* ToolFailed.make({
    message: String.isEmpty(written) ? message : `${message}\n\n${written}`,
    output: '',
  });
});

/**
 * Fails when something already answers at the origin, or holds the connection without answering: the dev server
 * could not take its port, and the readiness probe would mistake the other server for the Site.
 */
const checkFreePort = (origin: string, output: Ref.Ref<readonly string[]>) => {
  const inUse = startFailed(output, `${origin} is already in use: pass --port <a free port>`);

  return Effect.matchEffect(HttpClient.get(origin), {
    onFailure: Function.constant(Effect.void),
    onSuccess: Function.constant(inUse),
  }).pipe(
    Effect.timeoutOrElse({
      duration: PORT_CHECK_LIMIT,
      orElse: Function.constant(inUse),
    }),
  );
};

/**
 * Completes once nothing answers at the origin any more, or after the release limit: a stopped dev server's process
 * group is killed, but its port frees a moment later, and the next Site on the same port must not start before. A port
 * still held at the limit is logged as `dev_server_port_not_released`, and nothing here fails the scope that closes.
 */
export const awaitReleased = (origin: string) => {
  return HttpClient.get(origin).pipe(
    Effect.flip,
    Effect.retry(Schedule.spaced(PROBE_INTERVAL)),
    Effect.timeout(RELEASE_LIMIT),
    Effect.tapError(() => {
      return Effect.logWarning('dev_server_port_not_released').pipe(
        Effect.annotateLogs({
          origin,
        }),
      );
    }),
    Effect.ignore,
    Effect.catchDefect(Function.constant(Effect.void)),
  );
};

/**
 * Whether the dev server's output says its port was taken.
 */
const printedPortTaken = (lines: readonly string[]) => {
  return Array.some(lines, (line) => {
    return String.includes(line, PORT_TAKEN_TEXT);
  });
};

/**
 * Adds a finalizer to the calling scope that waits for the origin to be released, so it runs after the dev server's
 * process was stopped, which was added later. A dev server that could not take its port never held it, and whoever
 * did hold it keeps it, so nothing is waited for then.
 */
const releasedOnClose = (origin: string, output: Ref.Ref<readonly string[]>) => {
  return Effect.addFinalizer(() => {
    return Effect.flatMap(Ref.get(output), (lines) => {
      if (printedPortTaken(lines)) {
        return Effect.void;
      }

      return awaitReleased(origin);
    });
  });
};

/**
 * Completes once the dev server answers a request, whatever the answer.
 */
const answering = (origin: string) => {
  return HttpClient.get(origin).pipe(Effect.retry(Schedule.spaced(PROBE_INTERVAL)), Effect.asVoid);
};

/**
 * Waits until the dev server answers, failing when it ends or cannot be run first or stays silent past the startup
 * limit.
 */
const awaitStart = (ended: Deferred.Deferred<void, PlatformError.PlatformError>, output: Ref.Ref<readonly string[]>, origin: string) => {
  const exited = Effect.matchEffect(Deferred.await(ended), {
    onFailure: (cause) => {
      return startFailed(output, cause.message);
    },
    onSuccess: () => {
      return startFailed(output, 'it exited');
    },
  });

  return Effect.raceFirst(answering(origin), exited).pipe(
    Effect.timeoutOrElse({
      duration: STARTUP_LIMIT,
      orElse: () => {
        return startFailed(output, `it did not answer within ${Duration.format(STARTUP_LIMIT)}`);
      },
    }),
  );
};

/**
 * Applies the Site's schema migrations to the dev server's fresh database, as `studio-db migrate` does, so its pages
 * serve instead of answering 503 while migrations are pending. Each dev server migrates a database of its own
 * (`STUDIO_STATE_FOLDER`), so two at once never contend for one; a request that fails is asked again until the
 * migration limit, since the Worker of a dev server under load may still be loading or reloading when the first comes.
 */
export const migrateDatabase = Effect.fnUntraced(function* (origin: string, output: Ref.Ref<readonly string[]>) {
  const request = HttpClientRequest.post(`${origin}/admin/migrate`).pipe(HttpClientRequest.setHeader('studio-migration-token', TEST_MIGRATION_TOKEN));

  yield* Effect.gen(function* () {
    const response = yield* HttpClient.execute(request);

    return yield* HttpClientResponse.filterStatusOk(response);
  }).pipe(
    Effect.retry({
      schedule: Schedule.spaced(PROBE_INTERVAL),
      while: HttpClient.isTransientError,
    }),
    Effect.timeout(MIGRATION_LIMIT),
    Effect.catch((error) => {
      return startFailed(output, `its database could not be migrated: ${error.message}`);
    }),
  );
});

/**
 * Waits until the dev server answers, then migrates its database.
 */
const awaitReady = Effect.fnUntraced(function* (ended: Deferred.Deferred<void, PlatformError.PlatformError>, output: Ref.Ref<readonly string[]>, origin: string) {
  yield* awaitStart(ended, output, origin);
  yield* migrateDatabase(origin, output);
});

/**
 * Reaps the leftover dev servers of a registry, and logs a failure as `dev_server_reap_failed` instead of failing.
 */
const reapQuietly = (registry: string) => {
  return reapLeftoverDevServers(registry).pipe(
    Effect.tapError((error) => {
      return Effect.logWarning('dev_server_reap_failed').pipe(
        Effect.annotateLogs({
          reason: error.message,
          registry,
        }),
      );
    }),
    Effect.ignore,
    Effect.catchDefect(Function.constant(Effect.void)),
  );
};

/**
 * Kills the dev servers a run killed before this one left behind (and their workerd), which frees their ports and
 * memory, and returns where this run's entry will be. The reaping is best effort: a registry that cannot be read costs
 * only the reaping. Not learning this process's own id fails the start, since the run could not record its server.
 */
const reapLeftovers = Effect.fnUntraced(function* (port: number) {
  const owner = yield* ownProcessId;
  const registry = yield* packagePath(REGISTRY_DIRECTORY);

  const file = yield* entryFile({
    folder: registry,
    owner,
    port,
  });

  yield* reapQuietly(registry);

  return {
    file,
    folder: registry,
    owner,
    port,
  };
});

/**
 * Where this run records its dev server: the entry's location and the file it is written to.
 */
interface RunEntry extends OwnedEntryLocation {
  readonly file: string;
}

/**
 * Fails when the port is taken; only then makes the calling scope remove this run's own entry when it closes, after the
 * dev server was stopped, so a run that fails to start never touches the entry of the live run that holds the port.
 */
const claimPort = Effect.fnUntraced(function* (entry: RunEntry, origin: string, output: Ref.Ref<readonly string[]>) {
  yield* checkFreePort(origin, output);

  yield* forgetDevServerOnClose(entry.file, entry.owner);
});

/**
 * One start of the Site's dev server on the port of its options.
 */
const startSiteDevServer = Effect.fn('startSiteDevServer')(function* (options: SiteDevServerOptions) {
  const command = yield* devCommand(options);
  const output = yield* Ref.make<readonly string[]>([]);
  const origin = siteOrigin(options.port);

  const entry = yield* reapLeftovers(options.port);

  yield* claimPort(entry, origin, output);

  const ended = yield* Deferred.make<void, PlatformError.PlatformError>();

  yield* releasedOnClose(origin, output);
  yield* Effect.forkScoped(
    runServer(
      {
        command,
        entry,
      },
      output,
      ended,
    ),
  );
  yield* awaitReady(ended, output, origin);

  return {
    origin,
  };
});

/**
 * Runs the Site's dev server for as long as the calling scope lives and returns its origin once it answers: the
 * Worker in workerd with the mock sign-in, local R2, a migrated local D1, and every outbound request sent to the
 * stand-in. A picked port that another process took meanwhile is replaced by another picked one.
 */
export const siteDevServer = Effect.fn('siteDevServer')(function* (options: SiteDevServerOptions) {
  return yield* retryingTakenPort({
    port: options.port,
    repick: options.repick,
    start: (port) => {
      return startSiteDevServer({
        ...options,
        port,
      });
    },
  });
});
