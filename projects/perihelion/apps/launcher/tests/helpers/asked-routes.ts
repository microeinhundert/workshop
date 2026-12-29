import { provideBuilt } from '@microeinhundert/effect-kit';
import type { InstallState } from '@microeinhundert/updates';
import { Effect, Layer, Ref } from 'effect';
import { UrlParams } from 'effect/http';
import type { ServerBuild } from 'react-router';

import type { CommandForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { recordedReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { recordedStageLayer } from '#tests/helpers/recorded-stage.ts';
import { recordedUpdateLayer, thisLauncherLayer } from '#tests/helpers/this-launcher.ts';

/**
 * How the Stage is that a request is sent to.
 */
export interface Receiver {
  readonly install: InstallState;
  readonly isRefusing?: boolean;
  /**
   * Whether the answer to every command to the Stage is lost.
   */
  readonly isSilent?: boolean;
  readonly isUnderway?: boolean;
}

/**
 * Asks the routes of a build: gives the answer's status and text.
 */
const answered = Effect.fnUntraced(function* (build: ServerBuild, request: Request) {
  const answer = yield* routes.requestHandler(build);

  const response = yield* Effect.promise(() => {
    return answer(request);
  });

  const text = yield* Effect.promise(() => {
    return response.text();
  });

  return {
    status: response.status,
    text,
  };
});

/**
 * Makes what sends a request of the page to its route in a build: it gives the answer, and what the Stage was told.
 */
export const requestSender = (build: ServerBuild) => {
  return Effect.fnUntraced(function* (request: Request, receiver: Receiver) {
    const calls = yield* Ref.make<readonly string[]>([]);

    const recorded = {
      ...receiver,
      calls,
    };

    const servicesLayer = Layer.mergeAll(recordedStageLayer(recorded), recordedReportsLayer(recorded), recordedUpdateLayer(recorded), thisLauncherLayer);

    const { status, text } = yield* answered(build, request).pipe(provideBuilt(servicesLayer));
    const told = yield* Ref.get(calls);

    return {
      status,
      text,
      told,
    };
  });
};

/**
 * Makes what sends a form of the page to its route in a build.
 */
export const formSender = (build: ServerBuild) => {
  const send = requestSender(build);

  return ({ fields, path }: CommandForm, receiver: Receiver) => {
    const request = new Request(`http://launcher.test${path}`, {
      body: UrlParams.toString(fields),
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      method: 'POST',
    });

    return send(request, receiver);
  };
};
