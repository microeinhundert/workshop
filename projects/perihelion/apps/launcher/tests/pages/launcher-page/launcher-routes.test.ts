import { assert, describe, it } from '@effect/vitest';
import { InstallState } from '@microeinhundert/updates';
import { Effect, String } from 'effect';

import { transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { formOf } from '#tests/helpers/asked-by.ts';
import { sent, sentForm } from '#tests/helpers/sent-forms.ts';

/**
 * An installation that has only begun.
 */
const CHECKING = {
  install: InstallState.cases.Checking.make({}),
};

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
  ])('pass on "$call"', ({ call, form }) => {
    return Effect.gen(function* () {
      const { status, told } = yield* sentForm(form);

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
        isUnderway,
      });

      assert.strictEqual(answer.status, 200);
      assert.deepStrictEqual(answer.told, told);
    });
  });

  it.effect('answer a refusal as data, without its cause', () => {
    return Effect.gen(function* () {
      const { status, text } = yield* sentForm(formOf('soften'), {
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
        CHECKING,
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
          ...CHECKING,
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
        CHECKING,
      );

      assert.strictEqual(answer.status, status);
      assert.deepStrictEqual(answer.told, told);
    });
  });

  it.effect('say that there is no Stage to start', () => {
    return Effect.gen(function* () {
      const { text, told } = yield* sentForm(formOf('start'), CHECKING);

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
      const { status, told } = yield* sentForm({
        fields,
        path: '/show/transport',
      });

      assert.strictEqual(status, 400);
      assert.deepStrictEqual(told, []);
    });
  });

  it.effect('begin the changes the page follows with everything it shows, and know from then on that the page has answered', () => {
    return Effect.gen(function* () {
      const { text, told } = yield* sent(new Request('http://launcher.test/changes'), CHECKING);

      assert.include(text, '"install":{"_tag":"Checking"}');
      assert.include(text, '"run":{"_tag":"Stopped"}');
      assert.include(text, '"isOpeningPlayed":true');
      assert.include(text, '"voice":"ready"');
      assert.deepStrictEqual(told, ['the page has answered']);
    });
  });
});
