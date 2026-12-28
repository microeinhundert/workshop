import { NodeHttpServer, NodeServices } from '@effect/platform-node';
import { assert, inject } from '@effect/vitest';
import { runGlobalSetup } from '@microeinhundert/test-kit';
import { Cause, Context, Effect, Layer, Schema } from 'effect';
import { FetchHttpClient, HttpClient, HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from 'effect/http';
import type { TestProject } from 'vite-plus/test/node';

import { launcherBuilds, LauncherSource } from '#tests/helpers/launcher-builds.ts';

/**
 * What a test asks for.
 */
const BuildRequest = Schema.Struct({
  source: LauncherSource,
});

/**
 * The answer that there is no build, and why.
 */
const refusal = (reason: string) => {
  return Effect.succeed(
    HttpServerResponse.text(reason, {
      status: 500,
    }),
  );
};

/**
 * Serves the builds of a run on a free loopback port for the scope, since each test file runs in a process of its own:
 * who asks for a source waits for its build and gets its folder, or why it was not built. Gives the server's address,
 * and what forgets the builds.
 */
export const servedBuilds = Effect.gen(function* () {
  const { folderOf, forget } = yield* launcherBuilds;

  /**
   * Answers a request for a build.
   */
  const answer = Effect.gen(function* () {
    const { source } = yield* HttpServerRequest.schemaSearchParams(BuildRequest);
    const folder = yield* folderOf(source);

    return HttpServerResponse.text(folder);
  }).pipe(
    Effect.catch(({ message }) => {
      return refusal(message);
    }),
    Effect.catchDefect((defect) => {
      return refusal(Cause.pretty(Cause.die(defect)));
    }),
  );

  const services = yield* HttpRouter.serve(HttpRouter.add('GET', '/', answer), {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.build);

  const { address } = Context.get(services, HttpServer.HttpServer);

  return {
    address: HttpServer.formatAddress(address),
    forget,
  };
});

/**
 * Asks the server for the build of the source: gives its folder. The test fails with the reason where it was not built.
 */
export const buildFrom = Effect.fnUntraced(function* (address: string, source: LauncherSource) {
  const services = yield* Layer.build(FetchHttpClient.layer);

  const { status, text } = yield* Context.get(services, HttpClient.HttpClient).get(address, {
    urlParams: {
      source,
    },
  });

  const answer = yield* text;

  assert.strictEqual(status, 200, answer);

  return answer;
});

/**
 * The folder of the run's build of the source, which every test that opens it shares. It is there until the run ends,
 * and nobody writes into it.
 */
export const builtLauncher = (source: LauncherSource) => {
  return buildFrom(inject('launcherBuilds'), source);
};

/**
 * Hands the tests the address of the run's builds, and has a rerun of the watch mode build what it needs anew, since
 * the sources may have changed.
 */
const handedBuilds = Effect.fnUntraced(function* (project: TestProject) {
  const { address, forget } = yield* servedBuilds;
  const services = yield* Effect.context();

  yield* Effect.sync(() => {
    project.provide('launcherBuilds', address);
    project.onTestsRerun(() => {
      return Effect.runPromiseWith(services)(forget);
    });
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it builds each
 * Launcher the tests open once in a run, when the first test asks for it (`builtLauncher`), so a run that opens none
 * builds none. The teardown removes the builds.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(handedBuilds(project), NodeServices.layer);
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly launcherBuilds: string;
  }
}
