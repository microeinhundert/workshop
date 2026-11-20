import { Array, Duration, Effect, Path, Ref, Schedule, Stream } from 'effect';
import { HttpClient } from 'effect/http';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { siteEnvironment } from '#src/site/site-environment.ts';
import { SiteStartFailed } from '#src/site/site-start-failed.ts';

/**
 * The Site package, relative to this module's directory.
 */
const SITE_DIRECTORY = '../../../site';

/**
 * The Vite configuration the dev server runs with, next to this module.
 */
const OVERLAY_CONFIG = 'site-overlay.config.ts';

/**
 * How long the dev server may take to answer its first request.
 */
const STARTUP_LIMIT = Duration.seconds(90);

/**
 * Pause between two readiness probes.
 */
const PROBE_INTERVAL = Duration.millis(250);

/**
 * How long the dev server and its workerd get to stop before they are killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Lines of the dev server's output kept for a start failure.
 */
const OUTPUT_TAIL_LINES = 40;

/**
 * What a dev server is started with: the port it listens on and the stand-in its Worker reaches.
 */
export interface SiteDevServerOptions {
  readonly port: number;
  readonly standInOrigin: string;
}

/**
 * The Site's `vp dev` with the overlay configuration, run in the Site package with the browser-testing environment.
 * The spawner runs it as a process group, so stopping it also stops its workerd.
 */
const devCommand = Effect.fnUntraced(function* ({ port, standInOrigin }: SiteDevServerOptions) {
  const path = yield* Path.Path;
  const here = yield* path.fromFileUrl(new URL('.', import.meta.url));
  const site = path.resolve(here, SITE_DIRECTORY);
  const overlay = path.join(here, OVERLAY_CONFIG);

  return ChildProcess.make(path.join(site, 'node_modules', '.bin', 'vp'), ['dev', '--config', overlay, '--configLoader', 'native', '--port', `${port}`, '--strictPort'], {
    cwd: site,
    env: siteEnvironment(standInOrigin),
    extendEnv: true,
    forceKillAfter: SHUTDOWN_GRACE,
  });
});

/**
 * Keeps the last lines the dev server printed.
 */
const recordOutput = (handle: ChildProcessSpawner.ChildProcessHandle, output: Ref.Ref<readonly string[]>) => {
  return handle.all.pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.runForEach((line) => {
      return Ref.update(output, (lines) => {
        return Array.takeRight([...lines, line], OUTPUT_TAIL_LINES);
      });
    }),
    Effect.ignore,
  );
};

/**
 * Completes once the dev server answers a request, whatever the answer.
 */
const answering = (origin: string) => {
  return HttpClient.get(origin).pipe(Effect.retry(Schedule.spaced(PROBE_INTERVAL)), Effect.asVoid);
};

/**
 * Fails with the dev server's last output, for the given reason.
 */
const startFailed = Effect.fnUntraced(function* (output: Ref.Ref<readonly string[]>, reason: string) {
  const lines = yield* Ref.get(output);

  return yield* SiteStartFailed.make({ message: `The Site's dev server did not start: ${reason}.`, output: Array.join(lines, '\n') });
});

/**
 * Waits until the dev server answers, failing when it exits first or stays silent past the startup limit.
 */
const awaitStart = (handle: ChildProcessSpawner.ChildProcessHandle, output: Ref.Ref<readonly string[]>, origin: string) => {
  const exited = Effect.andThen(Effect.ignore(handle.exitCode), startFailed(output, 'it exited'));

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
 * Runs the Site's dev server for as long as the calling scope lives and returns its origin once it answers: the
 * Worker in workerd with the mock sign-in, local R2, and every outbound request sent to the stand-in.
 */
export const siteDevServer = Effect.fn('siteDevServer')(function* (options: SiteDevServerOptions) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const command = yield* devCommand(options);
  const output = yield* Ref.make<readonly string[]>([]);
  const origin = `http://localhost:${options.port}`;

  const handle = yield* Effect.catch(spawner.spawn(command), (cause) => {
    return startFailed(output, cause.message);
  });

  yield* Effect.forkScoped(recordOutput(handle, output));
  yield* awaitStart(handle, output, origin);

  return { origin };
});
