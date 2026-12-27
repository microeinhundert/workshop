import type { NodeServices } from '@effect/platform-node';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Cause, Deferred, Effect, Exit, Fiber, Layer } from 'effect';
import { Etag, HttpPlatform } from 'effect/http';
import type { App, BrowserWindow, Event, Protocol } from 'electron';

import { LAUNCHER_SCHEME } from '#src/app/lib/launcher-address.ts';
import { launcherAnswers, type LauncherSources } from '#src/app/lib/launcher-answers.ts';
import { launcherLogLayer } from '#src/app/lib/launcher-log.ts';
import { launcherWindow, showWindow } from '#src/app/lib/launcher-window.ts';
import type { LauncherServices } from '#src/pages/launcher-page/launcher-routes.ts';
import { crashOnRejection } from '#src/shared/lib/crash-on-rejection.ts';
import type { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * What reads the files of the page's build.
 */
const FILES_LAYER = HttpPlatform.layer.pipe(Layer.provide(Etag.layer));

/**
 * What the Launcher uses of Electron.
 */
export interface LauncherShell {
  readonly app: Pick<App, 'off' | 'on' | 'quit' | 'requestSingleInstanceLock' | 'whenReady'>;
  readonly openWindow: () => BrowserWindow;
  readonly protocol: Pick<Protocol, 'handle' | 'unhandle'>;
}

/**
 * What the Launcher needs of the machine.
 */
export type LauncherPlatform = LauncherFolder | NodeServices.NodeServices;

/**
 * What a Launcher is made of: where its answers come from, and the layer of the services its routes run with.
 */
interface LauncherParts extends LauncherSources {
  readonly services: Layer.Layer<LauncherServices, never, LauncherPlatform>;
}

/**
 * Answers the page's requests over the Launcher's own scheme, inside the app and with no port, for the scope.
 */
const servedByScheme = Effect.fn('servedByScheme')(function* ({ protocol }: LauncherShell, sources: LauncherSources) {
  const answer = yield* launcherAnswers(sources);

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
 * Logs what brought the Launcher down.
 */
const logCrash = (cause: Cause.Cause<unknown>) => {
  return Effect.logError('launcher_crashed').pipe(Effect.annotateLogs('cause', Cause.pretty(cause)));
};

/**
 * The Launcher from its page to its services, which runs until it is interrupted. What was opened last closes first:
 * the window, then the routes, then the services.
 */
const launcher = (shell: LauncherShell, { services, ...sources }: LauncherParts) => {
  /**
   * Opens the page once Electron is ready, and keeps it open.
   */
  const opened = Effect.gen(function* () {
    yield* crashOnRejection(() => {
      return shell.app.whenReady();
    });
    yield* servedByScheme(shell, sources);
    yield* windowShown(shell);

    return yield* Effect.never;
  });

  const running = opened.pipe(Effect.scoped, provideBuilt(Layer.merge(services, FILES_LAYER)));

  // The log is outermost, so it also has what goes wrong as the services open and close.
  return Effect.onErrorIf(running, Cause.hasDies, logCrash).pipe(provideBuilt(launcherLogLayer));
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
 * Runs the Launcher until the person quits it, and ends once its window, its routes and its services have closed. It
 * ends at once where a Launcher runs already, which comes to the front instead.
 */
export const runLauncher = Effect.fn('runLauncher')(function* (shell: LauncherShell, parts: LauncherParts) {
  if (!shell.app.requestSingleInstanceLock()) {
    return;
  }

  const quitAsked = yield* Deferred.make<void>();

  yield* holdQuit(shell.app, quitAsked);

  const running = yield* Effect.forkScoped(launcher(shell, parts));

  yield* Effect.raceFirst(Fiber.join(running), Deferred.await(quitAsked));
  // A race goes on before its loser has closed, and the app has to be held back until then.
  yield* Fiber.interrupt(running);

  const ended = yield* Fiber.await(running);

  // An interruption is how a quit ends it; a crash on the way out is one of the Launcher's.
  if (Exit.isFailure(ended) && Cause.hasDies(ended.cause)) {
    return yield* Effect.failCause(ended.cause);
  }
}, Effect.scoped);
