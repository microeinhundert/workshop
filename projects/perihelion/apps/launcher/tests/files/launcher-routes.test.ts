import { assert, describe, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, Ref } from 'effect';
import { UrlParams } from 'effect/http';

import * as answerFlashWarning from '#src/app/http/answer-flash-warning.ts';
import * as changes from '#src/app/http/changes.ts';
import * as retryInstall from '#src/app/http/retry-install.ts';
import * as setTransport from '#src/app/http/set-transport.ts';
import * as startStage from '#src/app/http/start-stage.ts';
import * as stopStage from '#src/app/http/stop-stage.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { type CommandForm, commandForm, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { recordedStageLayer } from '#tests/helpers/recorded-stage.ts';
import { buildOf } from '#tests/helpers/server-build.ts';

/**
 * The routes without a page, by the paths the page asks them at.
 */
const BUILD = buildOf({
  changes,
  'install/retry': retryInstall,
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

  const stageLayer = recordedStageLayer({
    ...receiver,
    calls,
  });

  const { status, text } = yield* answered(request).pipe(provideBuilt(stageLayer));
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
      form: commandForm('retry'),
    },
    {
      call: 'start /stage/Perihelion',
      form: commandForm('start'),
    },
    {
      call: 'stop',
      form: commandForm('stop'),
    },
    {
      call: 'flashes softened: true',
      form: commandForm('soften'),
    },
    {
      call: 'flashes softened: false',
      form: commandForm('flash'),
    },
    {
      call: 'playing: false at 32.5',
      form: transportForm({
        isPlaying: false,
        seconds: 32.5,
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
      const { status, text } = yield* sentForm(commandForm('soften'), {
        install: INSTALLED,
        isRefusing: true,
      });

      assert.strictEqual(status, 200);
      assert.include(text, 'StageCommandRefused');
      assert.notInclude(text, 'a wire broke');
    });
  });

  it.effect('say that there is no Stage to start', () => {
    return Effect.gen(function* () {
      const { text, told } = yield* sentForm(commandForm('start'), {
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
