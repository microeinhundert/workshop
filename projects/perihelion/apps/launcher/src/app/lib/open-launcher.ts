import { NodeHttpClient, NodeRuntime, NodeServices } from '@effect/platform-node';
import { type Config, Effect, Layer, type Option, Path, Runtime, type Scope } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { app, BrowserWindow, type CustomScheme, Menu, protocol } from 'electron';
import * as build from 'virtual:react-router/server-build';

import manifest from '#package.json' with { type: 'json' };
import { LAUNCHER_SCHEME } from '#src/app/lib/launcher-address.ts';
import { type LauncherPlatform, type LauncherShell, runLauncher } from '#src/app/lib/launcher-program.ts';
import { WINDOW_OPTIONS } from '#src/app/lib/launcher-window.ts';
import { sentryAddressOfLauncher } from '#src/app/lib/sentry-address-setting.ts';
import { stageSourceOfLauncher } from '#src/app/lib/stage-source-setting.ts';
import { voicePlaceOf } from '#src/app/lib/voice-place.ts';
import type { VoicePlace } from '#src/features/announcement/api/threaded-voice.ts';
import type { StageSource } from '#src/features/install/model/stage-source.ts';
import { thisMachine } from '#src/features/reports/api/this-machine.ts';
import { consentedReportsLayer } from '#src/features/reports/lib/consented-reports.ts';
import { sentryReportServiceLayer } from '#src/features/reports/lib/sentry-report-service.ts';
import type { Reports } from '#src/features/reports/model/reports.ts';
import type { StageServices } from '#src/pages/launcher-page/launcher-routes.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * What one Launcher has of its own: the folder its files are kept in, as a name beside those of other apps or as a
 * whole path, and the services its routes run with, made of where this build downloads the Stage from and where it has
 * its voice. The folder is held until everything of the Launcher's has closed, and is told without a wait, since
 * Electron takes it only before it is ready.
 */
interface LauncherOptions {
  readonly folder: Effect.Effect<string, Config.ConfigError, NodeServices.NodeServices | Scope.Scope>;
  readonly services: (source: Option.Option<StageSource>, voice: VoicePlace) => Layer.Layer<StageServices, never, LauncherPlatform | Reports>;
}

/**
 * Electron, as the Launcher uses it.
 */
const SHELL: LauncherShell = {
  app,
  openWindow: () => {
    return new BrowserWindow(WINDOW_OPTIONS);
  },
  process: globalThis.process,
  protocol,
};

/**
 * The menu: what every app has of its own, what a field is edited with, whose keys work only where the menu has them,
 * and its window.
 */
const LAUNCHER_MENU = Menu.buildFromTemplate([
  {
    label: 'Perihelion',
    submenu: [
      {
        role: 'about',
      },
      {
        type: 'separator',
      },
      {
        role: 'hide',
      },
      {
        role: 'hideOthers',
      },
      {
        role: 'unhide',
      },
      {
        type: 'separator',
      },
      {
        role: 'quit',
      },
    ],
  },
  {
    role: 'editMenu',
  },
  {
    role: 'windowMenu',
  },
]);

/**
 * The scheme of the Launcher's page, with the rights of `https`: an origin of its own, `fetch` and answers that stream.
 */
const PRIVILEGED_SCHEME: CustomScheme = {
  privileges: {
    secure: true,
    standard: true,
    stream: true,
    supportFetchAPI: true,
  },
  scheme: LAUNCHER_SCHEME,
};

/**
 * Reads the Launcher's settings and runs it in its folder until the person quits it.
 */
const launcherProgram = Effect.fn('launcherProgram')(function* ({ folder, services }: LauncherOptions) {
  const path = yield* Path.Path;
  const source = yield* stageSourceOfLauncher(import.meta.env.LAUNCHER_SETTINGS, app.isPackaged);
  const address = yield* sentryAddressOfLauncher(import.meta.env.LAUNCHER_SETTINGS, app.isPackaged);
  const voice = yield* voicePlaceOf(import.meta.dirname);
  const name = yield* folder;
  const launcherFolder = path.resolve(app.getPath('appData'), name);

  // Before the Launcher asks whether it runs alone, which Electron answers by this folder.
  app.setPath('userData', launcherFolder);

  yield* runLauncher(SHELL, {
    build,
    clientFolder: path.join(import.meta.dirname, '..', 'client'),
    reports: consentedReportsLayer(
      sentryReportServiceLayer({
        address,
        environment: app.isPackaged ? 'production' : 'development',
        names: thisMachine,
        version: manifest.version,
      }),
    ).pipe(Layer.provide([NodeHttpClient.layerUndici, SecureRandom.layerWebCrypto])),
    services: services(source, voice),
  }).pipe(Effect.provideService(LauncherFolder, launcherFolder));
}, Effect.scoped);

/**
 * Opens the Launcher as the app's main program. It is called as the app's main module loads, since Electron takes a
 * scheme's rights only before it is ready. The process ends once everything of the Launcher's has closed.
 */
export const openLauncher = (options: LauncherOptions): void => {
  protocol.registerSchemesAsPrivileged([PRIVILEGED_SCHEME]);
  app.setName('Perihelion');
  Menu.setApplicationMenu(LAUNCHER_MENU);

  launcherProgram(options).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain({
      teardown: (exit, _onExit) => {
        Runtime.defaultTeardown(exit, (code) => {
          app.exit(code);
        });
      },
    }),
  );
};
