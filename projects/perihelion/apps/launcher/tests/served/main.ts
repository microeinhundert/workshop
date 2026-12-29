import { createServer } from 'node:http';

import { NodeHttpServer, NodeRuntime, NodeServices } from '@effect/platform-node';
import { Console, Effect, FileSystem, Layer, Path, pipe, String } from 'effect';
import { Etag, HttpEffect, HttpPlatform, HttpServer } from 'effect/http';
import * as build from 'virtual:react-router/server-build';

import { LAUNCHER_PAGE } from '#src/app/lib/launcher-address.ts';
import { launcherAnswers } from '#src/app/lib/launcher-answers.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { thisLauncherLayer } from '#tests/helpers/this-launcher.ts';
import { answeredReportsLayer } from '#tests/served/answered-reports.ts';
import { standInServices } from '#tests/stand-in/stand-in-services.ts';

/**
 * Where the address of a browser's request begins, up to its path.
 */
const SERVED_ORIGIN = /^http:\/\/[^/]+\//u;

/**
 * A request as the Launcher's own page makes it: the same one, under the app's own scheme, from the page itself.
 */
const fromLauncher = (request: Request): Request => {
  const own = new Request(pipe(request.url, String.replace(SERVED_ORIGIN, LAUNCHER_PAGE)), request);

  own.headers.set('origin', pipe(LAUNCHER_PAGE, String.slice(0, -1)));

  return own;
};

/**
 * Answers a browser as the Launcher answers its window, with the same
 * page, files, routes and headers, and prints the address it does so at.
 */
const served = Effect.gen(function* () {
  const path = yield* Path.Path;

  const answer = yield* launcherAnswers({
    build,
    clientFolder: path.join(import.meta.dirname, '..', 'client'),
  });

  const answers = HttpEffect.fromWebHandler((request) => {
    return answer(fromLauncher(request));
  });

  yield* HttpServer.serveEffect(answers);
  yield* HttpServer.addressFormattedWith((address) => {
    return Console.log(address);
  });
});

/**
 * Where it listens: on a free port of this machine alone.
 */
const serverLayer = NodeHttpServer.layer(createServer, {
  host: '127.0.0.1',
  port: 0,
});

/**
 * The folder it keeps its own files in, such as the setting of the Opening: one of this run alone, which goes with it.
 */
const folderLayer = Layer.effect(
  LauncherFolder,
  Effect.flatMap(FileSystem.FileSystem, (fileSystem) => {
    return fileSystem.makeTempDirectoryScoped({
      prefix: 'perihelion-served-',
    });
  }),
);

/**
 * The Launcher it stands for, which stays open: here is no app to quit.
 */
const launcherLayer = Layer.merge(thisLauncherLayer, Layer.succeed(LauncherQuit, Effect.void));

/**
 * Everything it is served with.
 */
const servicesLayer = Layer.mergeAll(standInServices, answeredReportsLayer, HttpPlatform.layer.pipe(Layer.provide(Etag.layer))).pipe(
  Layer.provide(folderLayer),
  Layer.provideMerge(launcherLayer),
  Layer.provideMerge(serverLayer),
  Layer.provideMerge(NodeServices.layer),
);

/**
 * The Launcher in a browser, for as long as the process runs.
 */
const servedLayer = Layer.effectDiscard(served).pipe(Layer.provide(servicesLayer));

NodeRuntime.runMain(Layer.launch(servedLayer));
