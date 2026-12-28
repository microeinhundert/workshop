import { assert, describe, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, Layer, Ref, String } from 'effect';
import { UrlParams } from 'effect/http';

import * as answerFlashWarning from '#src/app/http/answer-flash-warning.ts';
import * as changes from '#src/app/http/changes.ts';
import * as chooseReports from '#src/app/http/choose-reports.ts';
import * as retryInstall from '#src/app/http/retry-install.ts';
import * as setTransport from '#src/app/http/set-transport.ts';
import * as startStage from '#src/app/http/start-stage.ts';
import * as stopStage from '#src/app/http/stop-stage.ts';
import * as takePageFault from '#src/app/http/take-page-fault.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { type CommandForm, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { formOf } from '#tests/helpers/asked-by.ts';
import { recordedReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { recordedStageLayer } from '#tests/helpers/recorded-stage.ts';
import { buildOf } from '#tests/helpers/server-build.ts';

/**
 * The routes without a page, by the paths the page asks them at.
 */
const BUILD = buildOf({
  changes,
  'install/retry': retryInstall,
  'reports/choice': chooseReports,
  'reports/page-fault': takePageFault,
  'show/flash-warning': answerFlashWarning,
  'show/transport': setTransport,
  'stage/start': startStage,
  'stage/stop': stopStage,
});

/**
 * An installed Stage.
 */
const INSTALLED = InstallState.cases.Installed.make({
  version: StageVersion.make('1.4.0'),
});

/**
 * An installation that has only begun.
 */
const CHECKING = InstallState.cases.Checking.make({});

/**
 * How the Stage is that a request is sent to.
 */
interface Receiver {
  readonly install: InstallState;
  readonly isRefusing?: boolean;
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
const sent = Effect.fnUntraced(function* (request: Request, receiver: Receiver) {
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
 * Sends a form of the page.
 */
const sentForm = ({ fields, path }: CommandForm, receiver: Receiver) => {
  const request = new Request(`http://launcher.test${path}`, {
    body: UrlParams.toString(fields),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    method: 'POST',
  });

  return sent(request, receiver);
};

describe('the routes of the page', () => {
  it.effect.each([
    {
      call: 'retry',
      form: formOf('retry'),
    },
    {
      call: 'start /stage/Perihelion 1.4.0',
      form: formOf('start'),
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
    {
      call: 'playing: true where it stands',
      form: transportForm({
        isPlaying: true,
      }),
    },
  ])('tell the Stage "$call"', ({ call, form }) => {
    return Effect.gen(function* () {
      const { status, told } = yield* sentForm(form, {
        install: INSTALLED,
      });

      assert.strictEqual(status, 200);
      assert.deepStrictEqual(told, [call]);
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
      assert.deepStrictEqual(told, []);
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

  it.effect('begin the changes the page follows with everything it shows', () => {
    return Effect.gen(function* () {
      const { text } = yield* sent(new Request('http://launcher.test/changes'), {
        install: CHECKING,
      });

      assert.include(text, '"install":{"_tag":"Checking"}');
      assert.include(text, '"run":{"_tag":"Stopped"}');
    });
  });
});
