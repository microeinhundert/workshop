import { InstallState, VersionNumber } from '@microeinhundert/updates';

import * as answerFlashWarning from '#src/app/http/answer-flash-warning.ts';
import * as changes from '#src/app/http/changes.ts';
import * as chooseOpening from '#src/app/http/choose-opening.ts';
import * as chooseReports from '#src/app/http/choose-reports.ts';
import * as moveLauncher from '#src/app/http/move-launcher.ts';
import * as restartLauncher from '#src/app/http/restart-launcher.ts';
import * as retryInstall from '#src/app/http/retry-install.ts';
import * as setTransport from '#src/app/http/set-transport.ts';
import * as skipOpening from '#src/app/http/skip-opening.ts';
import * as startShow from '#src/app/http/start-show.ts';
import * as startStage from '#src/app/http/start-stage.ts';
import * as stopStage from '#src/app/http/stop-stage.ts';
import * as takePageFault from '#src/app/http/take-page-fault.ts';
import type { CommandForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { formSender, type Receiver, requestSender } from '#tests/helpers/asked-routes.ts';
import { buildOf } from '#tests/helpers/server-build.ts';

/**
 * The routes without a page, by the paths the page asks them at.
 */
const BUILD = buildOf({
  changes,
  'install/retry': retryInstall,
  'launcher/move': moveLauncher,
  'launcher/restart': restartLauncher,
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
const INSTALLED = InstallState.cases.Installed.make({
  version: VersionNumber.make('1.4.0'),
});

/**
 * Sends a request of the page to its route: gives the answer, and what the Stage was told.
 */
export const sent = requestSender(BUILD);

/**
 * Sends a form of the page to its route.
 */
const sentTo = formSender(BUILD);

/**
 * Sends a form of the page, to an installed Stage that takes it unless another is given.
 */
export const sentForm = (form: CommandForm, receiver: Partial<Receiver> = {}) => {
  return sentTo(form, {
    install: INSTALLED,
    ...receiver,
  });
};
