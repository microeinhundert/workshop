import { Effect, ErrorReporter, Predicate, Stream, String } from 'effect';
import { HttpBody, HttpEffect, type HttpServerRequest, HttpServerResponse, HttpStaticServer } from 'effect/http';
import type { ServerBuild } from 'react-router';

import { isLauncherAddress, LAUNCHER_PAGE } from '#src/app/lib/launcher-address.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Whether an address is that of a file of the page's build, all of which Vite puts into one folder.
 */
const isFileAddress = String.startsWith(`${LAUNCHER_PAGE}assets/`);

/**
 * What the answers are made of.
 */
export interface LauncherSources {
  /**
   * React Router's server build.
   */
  readonly build: ServerBuild;
  /**
   * The path of the folder with the files of the page's build.
   */
  readonly clientFolder: string;
}

/**
 * Reports a file that breaks off while it is sent: it is only opened then, after its answer has begun, when nothing
 * else hears of a failure.
 */
const withReportedBody = (response: HttpServerResponse.HttpServerResponse) => {
  const { body, headers } = response;

  if (!Predicate.isTagged(body, 'Stream')) {
    return response;
  }

  const reported = Stream.tapCause(body.stream, ErrorReporter.report);

  return HttpServerResponse.setBody(response, HttpBody.stream(reported, body.contentType, body.contentLength)).pipe(HttpServerResponse.setHeaders(headers));
};

/**
 * Makes what answers the page's requests: a file of its build by its path, which never leaves the build's folder, and
 * everything else by the routes. An address that is not the Launcher's own has nothing.
 */
export const launcherAnswers = Effect.fn('launcherAnswers')(function* ({ build, clientFolder }: LauncherSources) {
  const files = yield* HttpStaticServer.make({
    index: undefined,
    root: clientFolder,
  });

  // With the Launcher's own services, so a file that cannot be read is reported as the crash of a route is.
  const services = yield* Effect.context();
  const reportedFiles = Effect.map(files, withReportedBody);
  const answerFile = HttpEffect.toWebHandlerWith<never, HttpServerRequest.HttpServerRequest>(services)(reportedFiles);
  const answerRoute = yield* routes.requestHandler(build);

  return (request: Request): Promise<Response> => {
    if (!isLauncherAddress(request.url)) {
      return Promise.resolve(
        new Response(null, {
          status: 404,
        }),
      );
    }

    if (isFileAddress(request.url)) {
      return answerFile(request);
    }

    return answerRoute(request);
  };
});
