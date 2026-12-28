import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, Layer, Ref } from 'effect';
import { UrlParams } from 'effect/http';

import * as answerFlashWarning from '#src/app/http/answer-flash-warning.ts';
import * as changes from '#src/app/http/changes.ts';
import * as chooseOpening from '#src/app/http/choose-opening.ts';
import * as chooseReports from '#src/app/http/choose-reports.ts';
import * as retryInstall from '#src/app/http/retry-install.ts';
import * as setTransport from '#src/app/http/set-transport.ts';
import * as skipOpening from '#src/app/http/skip-opening.ts';
import * as startShow from '#src/app/http/start-show.ts';
import * as startStage from '#src/app/http/start-stage.ts';
import * as stopStage from '#src/app/http/stop-stage.ts';
import * as takePageFault from '#src/app/http/take-page-fault.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import type { CommandForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { recordedReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { recordedStageLayer } from '#tests/helpers/recorded-stage.ts';
import { buildOf } from '#tests/helpers/server-build.ts';

/**
 * The routes without a page, by the paths the page asks them at.
 */
const BUILD = buildOf({
  changes,
  'install/retry': retryInstall,
  'opening/choice': chooseOpening,
  'reports/choice': chooseReports,
  'reports/page-fault': takePageFault,
  'show/flash-warning': answerFlashWarning,
  'show/skip-opening': skipOpening,
  'show/start': startShow,
  'show/transport': setTransport,
  'stage/start': startStage,
  'stage/stop': stopStage,
});

/**
 * An installed Stage.
 */
export const INSTALLED = InstallState.cases.Installed.make({
  version: StageVersion.make('1.4.0'),
});

/**
 * How the Stage is that a request is sent to.
 */
interface Receiver {
  readonly install: InstallState;
  readonly isRefusing?: boolean;
  readonly isSilent?: boolean;
}

/**
 * Asks the routes: gives the answer's status and text.
 */
const answered = Effect.fnUntraced(function* (request: Request) {
  const answer = yield* routes.requestHandler(BUILD);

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
 * Sends a request of the page to its route: gives the answer, and what the Stage was told.
 */
export const sent = Effect.fnUntraced(function* (request: Request, receiver: Receiver) {
  const calls = yield* Ref.make<readonly string[]>([]);

  const recorded = {
    ...receiver,
    calls,
  };

  const servicesLayer = Layer.merge(recordedStageLayer(recorded), recordedReportsLayer(recorded));

  const { status, text } = yield* answered(request).pipe(provideBuilt(servicesLayer));
  const told = yield* Ref.get(calls);

  return {
    status,
    text,
    told,
  };
});

/**
 * Sends a form of the page, to an installed Stage that takes it unless another is given.
 */
export const sentForm = ({ fields, path }: CommandForm, receiver: Partial<Receiver> = {}) => {
  const request = new Request(`http://launcher.test${path}`, {
    body: UrlParams.toString(fields),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    method: 'POST',
  });

  return sent(request, {
    install: INSTALLED,
    ...receiver,
  });
};
