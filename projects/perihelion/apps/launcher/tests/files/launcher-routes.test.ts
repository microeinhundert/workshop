import { assert, describe, it } from '@effect/vitest';
import { InstallState, VersionNumber } from '@microeinhundert/updates';
import { Effect, String } from 'effect';

import * as answerFlashWarning from '#src/app/http/answer-flash-warning.ts';
import * as changes from '#src/app/http/changes.ts';
import * as chooseReports from '#src/app/http/choose-reports.ts';
import * as moveLauncher from '#src/app/http/move-launcher.ts';
import * as restartLauncher from '#src/app/http/restart-launcher.ts';
import * as retryInstall from '#src/app/http/retry-install.ts';
import * as setTransport from '#src/app/http/set-transport.ts';
import * as startStage from '#src/app/http/start-stage.ts';
import * as stopStage from '#src/app/http/stop-stage.ts';
import * as takePageFault from '#src/app/http/take-page-fault.ts';
import { type CommandForm, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { formOf } from '#tests/helpers/asked-by.ts';
import { formSender, requestSender } from '#tests/helpers/asked-routes.ts';
import { buildOf } from '#tests/helpers/server-build.ts';

/**
 * The routes without a page, by the paths the page asks them at.
 */
const BUILD = buildOf({
  changes,
  'install/retry': retryInstall,
  'launcher/move': moveLauncher,
  'launcher/restart': restartLauncher,
  'reports/choice': chooseReports,
  'reports/page-fault': takePageFault,
  'show/flash-warning': answerFlashWarning,
  'show/transport': setTransport,
  'stage/start': startStage,
  'stage/stop': stopStage,
});

/**
 * Sends a request of the page to its route: gives the answer, and what the Stage was told.
 */
const sent = requestSender(BUILD);

/**
 * Sends a form of the page.
 */
const sentForm = formSender(BUILD);

/**
 * An installed Stage.
 */
const INSTALLED = InstallState.cases.Installed.make({
  version: VersionNumber.make('1.4.0'),
});

/**
 * An installation that has only begun.
 */
const CHECKING = InstallState.cases.Checking.make({});

describe('the routes of the page', () => {
  it.effect.each([
    {
      call: 'retry',
      form: formOf('retry'),
    },
    {
      call: 'restart the Launcher',
      form: formOf('restart'),
    },
    {
      call: 'move the Launcher',
      form: formOf('move'),
    },
    {
      call: 'stop',
      form: formOf('stop'),
    },
    {
      call: 'flashes softened: true',
      form: formOf('soften'),
    },
    {
      call: 'flashes softened: false',
      form: formOf('flash'),
    },
    {
      call: 'playing: false at 32.5',
      form: transportForm({
        isPlaying: false,
        seconds: 32.5,
      }),
    },
  ])('pass on "$call"', ({ call, form }) => {
    return Effect.gen(function* () {
      const { status, told } = yield* sentForm(form, {
        install: INSTALLED,
      });

      assert.strictEqual(status, 200);
      assert.deepStrictEqual(told, [call]);
    });
  });

  it.effect.each([
    {
      isUnderway: false,
      told: ['ask what starts', 'start /stage/Perihelion 1.4.0'],
      what: 'start the installed Stage where none is underway',
    },
    {
      isUnderway: true,
      told: [],
      what: 'ask for no Stage where one is underway',
    },
  ])('$what', ({ isUnderway, told }) => {
    return Effect.gen(function* () {
      const answer = yield* sentForm(formOf('start'), {
        install: INSTALLED,
        isUnderway,
      });

      assert.strictEqual(answer.status, 200);
      assert.deepStrictEqual(answer.told, told);
    });
  });

  it.effect('answer a refusal as data, without its cause', () => {
    return Effect.gen(function* () {
      const { status, text } = yield* sentForm(formOf('soften'), {
        install: INSTALLED,
        isRefusing: true,
      });

      assert.strictEqual(status, 200);
      assert.include(text, 'StageCommandRefused');
      assert.notInclude(text, 'a wire broke');
    });
  });

  it.effect.each([
    {
      failure: 'LauncherNotReplaced',
      form: formOf('restart'),
      what: 'a restart for which no newer Launcher can take the place',
    },
    {
      failure: 'LauncherPlaceTaken',
      form: formOf('move'),
      what: 'a move to where another Launcher lies',
    },
  ])('answer $what as data', ({ failure, form }) => {
    return Effect.gen(function* () {
      const { status, text } = yield* sentForm(form, {
        install: INSTALLED,
        isRefusing: true,
      });

      assert.strictEqual(status, 200);
      assert.include(text, failure);
    });
  });

  it.effect.each([
    {
      areSent: 'true',
    },
    {
      areSent: 'false',
    },
  ])('keep the choice whether reports are sent, "$areSent"', ({ areSent }) => {
    return Effect.gen(function* () {
      const { status, told } = yield* sentForm(
        {
          fields: {
            areSent,
          },
          path: '/reports/choice',
        },
        {
          install: CHECKING,
        },
      );

      assert.strictEqual(status, 200);
      assert.deepStrictEqual(told, [`reports sent: ${areSent}`]);
    });
  });

  it.effect('answer a choice that could not be kept as data, without its cause', () => {
    return Effect.gen(function* () {
      const { text } = yield* sentForm(
        {
          fields: {
            areSent: 'true',
          },
          path: '/reports/choice',
        },
        {
          install: CHECKING,
          isRefusing: true,
        },
      );

      assert.include(text, 'ChoiceNotKept');
      assert.notInclude(text, 'a disk is full');
    });
  });

  it.effect.each([
    {
      name: 'takes',
      stack: 'at glow (launcher://app/assets/page.js:3:14)',
      status: 200,
      told: ['page fault: TypeError: no such lamp'],
    },
    {
      name: 'refuses the endless stack of',
      stack: String.repeat('at glow\n', 10_000),
      status: 400,
      told: [],
    },
  ])('$name an error of the page', ({ stack, status, told }) => {
    return Effect.gen(function* () {
      const answer = yield* sentForm(
        {
          fields: {
            message: 'no such lamp',
            name: 'TypeError',
            stack,
          },
          path: '/reports/page-fault',
        },
        {
          install: CHECKING,
        },
      );

      assert.strictEqual(answer.status, status);
      assert.deepStrictEqual(answer.told, told);
    });
  });

  it.effect('say that there is no Stage to start', () => {
    return Effect.gen(function* () {
      const { text, told } = yield* sentForm(formOf('start'), {
        install: CHECKING,
      });

      assert.include(text, 'StageNotInstalled');
      assert.deepStrictEqual(told, ['ask what starts']);
    });
  });

  it.effect.each([
    {
      isPlaying: 'maybe',
      seconds: '12',
    },
    {
      isPlaying: 'true',
      seconds: '',
    },
    {
      isPlaying: 'true',
      seconds: '0x10',
    },
  ])('refuse the form "$isPlaying" at "$seconds", which the page never writes', (fields) => {
    return Effect.gen(function* () {
      const form: CommandForm = {
        fields,
        path: '/show/transport',
      };

      const { status, told } = yield* sentForm(form, {
        install: INSTALLED,
      });

      assert.strictEqual(status, 400);
      assert.deepStrictEqual(told, []);
    });
  });

  it.effect('begin the changes the page follows with everything it shows, and know from then on that the page has answered', () => {
    return Effect.gen(function* () {
      const { text, told } = yield* sent(new Request('http://launcher.test/changes'), {
        install: CHECKING,
      });

      assert.include(text, '"install":{"_tag":"Checking"}');
      assert.include(text, '"run":{"_tag":"Stopped"}');
      assert.deepStrictEqual(told, ['the page has answered']);
    });
  });
});
