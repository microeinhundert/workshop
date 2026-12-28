import { assert, describe, it } from '@effect/vitest';
import { LONGEST_ARTIST_NAME } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Effect, String } from 'effect';

import { openingForm, showForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { EMPTY_FIELDS } from '#src/pages/launcher-page/opening-fields.ts';
import { formOf } from '#tests/helpers/asked-by.ts';
import { RECORDED_ANNOUNCEMENT } from '#tests/helpers/recorded-opening.ts';
import { sentForm } from '#tests/helpers/sent-forms.ts';

/**
 * A Stage and a disk that take nothing.
 */
const REFUSING = {
  isRefusing: true,
};

describe('the routes of the Opening', () => {
  it.effect.each([
    {
      call: 'skip the Opening',
      form: formOf('skip'),
    },
    {
      call: 'playing: false at 0',
      form: formOf('rewind'),
    },
    {
      call: 'Opening played: true',
      form: openingForm(true),
    },
    {
      call: 'Opening played: false',
      form: openingForm(false),
    },
    {
      call: 'start the Show, Opening: false, artist: undefined, announcement: undefined',
      form: showForm(EMPTY_FIELDS, false),
    },
  ])('tell "$call"', ({ call, form }) => {
    return Effect.gen(function* () {
      const { status, told } = yield* sentForm(form);

      assert.strictEqual(status, 200);
      assert.deepStrictEqual(told, [call]);
    });
  });

  it.effect.each([
    {
      answered: 'flashes softened: true',
      form: formOf('soften'),
    },
    {
      answered: 'flashes softened: false',
      form: formOf('flash'),
    },
  ])('hold the Show at its beginning before they answer "$answered"', ({ answered, form }) => {
    return Effect.gen(function* () {
      const { told } = yield* sentForm(form);

      assert.deepStrictEqual(told, ['playing: false at 0', answered]);
    });
  });

  it.effect.each([
    {
      announced: 'announce Sigur Rós, said as See-ur Rose',
      artist: 'Sigur Rós',
      fields: {
        artist: '  Sigur Rós ',
        sayAs: 'See-ur Rose',
      },
    },
    {
      announced: 'announce !!!, said as written',
      artist: '!!!',
      fields: {
        artist: '!!!',
        sayAs: ' ',
      },
    },
    {
      announced: 'announce nobody',
      artist: undefined,
      fields: {
        artist: '',
        sayAs: 'Nobody',
      },
    },
  ])('$announced, and start the Show with the Opening', ({ announced, artist, fields }) => {
    return Effect.gen(function* () {
      const { status, told } = yield* sentForm(showForm(fields, true));

      assert.strictEqual(status, 200);
      assert.deepStrictEqual(told, [announced, `start the Show, Opening: true, artist: ${artist}, announcement: ${RECORDED_ANNOUNCEMENT}`]);
    });
  });

  it.effect.each([
    {
      form: formOf('skip'),
      name: 'a skip',
    },
    {
      form: showForm(EMPTY_FIELDS, true),
      name: 'a start with the Opening',
    },
    {
      form: showForm(EMPTY_FIELDS, false),
      name: 'a start without it',
    },
  ])('answer $name the Stage refuses as data', ({ form }) => {
    return Effect.gen(function* () {
      const { status, text } = yield* sentForm(form, REFUSING);

      assert.strictEqual(status, 200);
      assert.include(text, 'StageCommandRefused');
    });
  });

  it.effect('answer a choice that could not be kept as data, without its cause', () => {
    return Effect.gen(function* () {
      const { text } = yield* sentForm(openingForm(false), REFUSING);

      assert.include(text, 'OpeningNotKept');
      assert.notInclude(text, 'a disk is full');
    });
  });

  it.effect('refuse a name the page never sends, without saying it back', () => {
    return Effect.gen(function* () {
      const artist = String.repeat('W', LONGEST_ARTIST_NAME + 1);

      const { status, text, told } = yield* sentForm({
        fields: {
          artist,
          hasOpening: 'true',
        },
        path: '/show/start',
      });

      assert.strictEqual(status, 400);
      assert.notInclude(text, artist);
      assert.deepStrictEqual(told, []);
    });
  });
});
