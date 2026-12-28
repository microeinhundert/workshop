import type { NodeServices } from '@effect/platform-node';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { type AppManifest, type AppSeal, AppStart, startApp } from '@microeinhundert/updates/mac-app';
import { Cause, Deferred, Duration, Effect, Exit, Fiber, Function, Layer } from 'effect';
import type { Signature } from 'effect/crypto';
import { Etag, type HttpClient, HttpPlatform } from 'effect/http';
import type { App, BrowserWindow, Event, Protocol } from 'electron';

import { LAUNCHER_SCHEME } from '#src/app/lib/launcher-address.ts';
import { launcherAnswers, type LauncherSources } from '#src/app/lib/launcher-answers.ts';
import { launcherLogLayer } from '#src/app/lib/launcher-log.ts';
import { launcherWindow, showWindow } from '#src/app/lib/launcher-window.ts';
import { type FaultSources, watchFaults } from '#src/app/lib/process-faults.ts';
import { launcherAppSettings } from '#src/features/launcher-update/lib/launcher-app-settings.ts';
import { LauncherOpening } from '#src/features/launcher-update/model/launcher-opening.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import type { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { Reports } from '#src/features/reports/model/reports.ts';
import type { WorkServices } from '#src/pages/launcher-page/launcher-routes.ts';
import { crashOnRejection } from '#src/shared/lib/crash-on-rejection.ts';
import { traced, withoutTraces } from '#src/shared/lib/launcher-trace.ts';
import type { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * What reads the files of the page's build.
 */
const FILES_LAYER = HttpPlatform.layer.pipe(Layer.provide(Etag.layer));

/**
 * How long the Launcher may take to close. The Stage and the unpackings of a newer Stage and a newer Launcher get five
 * seconds each to end before they are killed, one after the other at worst; what takes longer than this hangs, as a
 * process the system cannot end does, and must not keep the Launcher from quitting. The last reports then get two
 * seconds more, so a quit takes 20 at most. A newer Launcher that is to take the place waits for this one longer than
 * that: half a minute.
 */
const CLOSING_LIMIT = Duration.seconds(18);

/**
 * What the Launcher uses of Electron.
 */
export interface LauncherShell extends FaultSources {
  readonly app: Pick<App, 'off' | 'on' | 'quit' | 'requestSingleInstanceLock' | 'whenReady'>;
  readonly openWindow: () => BrowserWindow;
  readonly protocol: Pick<Protocol, 'handle' | 'unhandle'>;
}

/**
 * What the Launcher needs of the machine, with its network and the Mac's own programs that look at an app, and of the
 * build it was started from.
 */
type LauncherPlatform = AppManifest | AppSeal | HttpClient.HttpClient | LauncherFolder | NodeServices.NodeServices | Signature.Signature | ThisLauncher;

/**
 * The services of a Launcher, over what it gives them.
 */
export type WorkLayer = Layer.Layer<WorkServices, never, LauncherOpening | LauncherPlatform | LauncherQuit | Reports>;

/**
 * What a Launcher is made of: where its answers come from, the layer of its reports, which also sends what goes wrong
 * around it, and the layer of what installs and runs the Stage and keeps the Launcher current.
 */
interface LauncherParts extends LauncherSources {
  readonly reports: Layer.Layer<Reports, never, LauncherPlatform>;
  readonly services: WorkLayer;
}

/**
 * Answers the page's requests over the Launcher's own scheme, inside the app and with no port, for the scope.
 */
const servedByScheme = Effect.fn('servedByScheme')(function* ({ protocol }: LauncherShell, answer: (request: Request) => Promise<Response>) {
  yield* Effect.acquireRelease(
    Effect.sync(() => {
      protocol.handle(LAUNCHER_SCHEME, answer);
    }),
    () => {
      return Effect.sync(() => {
        protocol.unhandle(LAUNCHER_SCHEME);
      });
    },
  );
});

/**
 * Shows the window for the scope, and brings it to the front whenever the Launcher is opened again.
 */
const windowShown = Effect.fn('windowShown')(function* ({ app, openWindow }: LauncherShell) {
  const window = yield* launcherWindow(openWindow);

  /**
   * Brings the one window to the front.
   */
  const show = () => {
    showWindow(window);
  };

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      app.on('second-instance', show);
    }),
    () => {
      return Effect.sync(() => {
        app.off('second-instance', show);
      });
    },
  );
});

/**
 * Logs what brought the Launcher down, and reports it.
 */
const reportCrash = (cause: Cause.Cause<unknown>) => {
  return Effect.logError('launcher_crashed').pipe(
    Effect.annotateLogs('cause', Cause.pretty(cause)),
    Effect.andThen(
      Reports.use(({ reportCause }) => {
        return reportCause(cause);
      }),
    ),
  );
};

/**
 * What the Launcher is to do as it starts: open, or leave for another one that takes its place.
 */
const launcherStart = Effect.flatMap(launcherAppSettings, startApp);

/**
 * The Launcher from its page to its services, which runs until it is interrupted. What was opened last closes first:
 * the window, then the routes, then the services. It opens none of them and ends at once where another one takes its
 * place.
 */
const launcher = (shell: LauncherShell, { services, ...sources }: Omit<LauncherParts, 'reports'>) => {
  /**
   * Opens the page once Electron is ready, and keeps it open.
   */
  const opened = Effect.gen(function* () {
    // Outside the trace: the answers go on for as long as the page is open.
    const answer = yield* launcherAnswers(sources);

    yield* Effect.gen(function* () {
      yield* crashOnRejection(() => {
        return shell.app.whenReady();
      });
      yield* servedByScheme(shell, answer);
      yield* windowShown(shell);
    }).pipe(traced('launcher.open'));

    return yield* Effect.never;
  });

  // The quit of the menu, which `holdQuit` holds back until everything has closed.
  const quit = Effect.sync(() => {
    shell.app.quit();
  });

  const running = opened.pipe(Effect.scoped, provideBuilt(Layer.merge(services, FILES_LAYER)), Effect.provideService(LauncherQuit, quit));

  const started = Effect.flatMap(
    launcherStart,
    AppStart.$match({
      Leave: Function.constant(Effect.void),
      Open: (opening) => {
        return Effect.provideService(running, LauncherOpening, opening);
      },
    }),
  );

  const watched = Effect.andThen(watchFaults(shell), started).pipe(Effect.scoped);

  return Effect.onErrorIf(watched, Cause.hasDies, reportCrash).pipe(withoutTraces);
};

/**
 * Holds the app back for the scope each time it is about to quit, so what runs can close first, and completes the given
 * deferred as the person asks for it.
 */
const holdQuit = Effect.fn('holdQuit')(function* (app: LauncherShell['app'], asked: Deferred.Deferred<void>) {
  const services = yield* Effect.context();

  /**
   * Keeps the app from quitting, and says that the person asked for it.
   */
  const holdBack = (event: Event) => {
    event.preventDefault();
    Effect.runSyncWith(services)(Deferred.succeed(asked, undefined));
  };

  /**
   * Quits with the window: a Launcher without one is of no use.
   */
  const quit = () => {
    app.quit();
  };

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      app.on('before-quit', holdBack);
      app.on('window-all-closed', quit);
    }),
    () => {
      return Effect.sync(() => {
        app.off('before-quit', holdBack);
        app.off('window-all-closed', quit);
      });
    },
  );
});

/**
 * Says that the Launcher quits before everything of its own has closed.
 */
const logUnclosed = Effect.logError('launcher_quit_unfinished').pipe(Effect.as(Exit.void));

/**
 * Closes the Launcher and waits for that, but no longer than {@link CLOSING_LIMIT}. It fails as the Launcher did where
 * that went wrong: an interruption is how a quit ends it, and a crash on the way out is one of the Launcher's.
 */
const closeInTime = Effect.fnUntraced(function* <Failure>(running: Fiber.Fiber<void, Failure>) {
  const ended = yield* Fiber.interrupt(running).pipe(
    Effect.andThen(Fiber.await(running)),
    Effect.timeoutOrElse({
      duration: CLOSING_LIMIT,
      orElse: Function.constant(logUnclosed),
    }),
  );

  if (Exit.isFailure(ended) && !Cause.hasInterruptsOnly(ended.cause)) {
    return yield* Effect.failCause(ended.cause);
  }
});

/**
 * Runs an effect until it ends or the deferred is completed, and ends once it has closed.
 */
const runUntil = <Failure, Requirements>(running: Effect.Effect<void, Failure, Requirements>, quitAsked: Deferred.Deferred<void>) => {
  // Apart from this fiber, which would otherwise wait for it however long it takes to close.
  return Effect.acquireUseRelease(
    Effect.forkDetach(running),
    (fiber) => {
      return Effect.raceFirst(Fiber.await(fiber), Deferred.await(quitAsked));
    },
    closeInTime,
  );
};

/**
 * Runs the Launcher until the person quits it, and ends once its window, its routes and its services have closed.
 */
const runAlone = Effect.fnUntraced(function* (shell: LauncherShell, { reports, ...parts }: LauncherParts) {
  const quitAsked = yield* Deferred.make<void>();

  // Around the log, whose last lines are written as it closes.
  yield* holdQuit(shell.app, quitAsked);
  // The log and the reports are around the Launcher, so they also have what its start finds of an earlier change, and
  // what goes wrong as the services open and close.
  yield* runUntil(launcher(shell, parts), quitAsked).pipe(provideBuilt(reports), provideBuilt(launcherLogLayer));
}, Effect.scoped);

/**
 * Runs the Launcher until the person quits it. It ends at once where a Launcher runs already, which comes to the front
 * instead, and before a window opens where a newer one that is ready takes its place, which opens once this one is
 * gone.
 */
export const runLauncher = Effect.fn('runLauncher')(function* (shell: LauncherShell, parts: LauncherParts) {
  // Before the log is opened, which would take the place of that of the Launcher that runs.
  if (shell.app.requestSingleInstanceLock()) {
    yield* runAlone(shell, parts);
  }
});
