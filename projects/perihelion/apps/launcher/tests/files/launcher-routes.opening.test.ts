import { assert, describe, it } from '@effect/vitest';
import { LONGEST_ARTIST_NAME } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Effect, Record, String } from 'effect';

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
  ])('tell "$call"', ({ call, form }) => {
    return Effect.gen(function* () {
      const { status, told } = yield* sentForm(form);

      assert.strictEqual(status, 200);
      assert.deepStrictEqual(told, [call]);
    });
  });

  it.effect('start the Show without the Opening in its turn among those with one', () => {
    return Effect.gen(function* () {
      const { told } = yield* sentForm(showForm(EMPTY_FIELDS, false));

      assert.deepStrictEqual(told, ['begin unannounced', 'start the Show, Opening: false, artist: undefined, announcement: undefined']);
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

  it.effect.each([
    {
      failure: 'StageCommandRefused',
      noted: 'surely not begun',
      receiver: REFUSING,
    },
    {
      failure: 'StageCommandUnanswered',
      noted: 'may have begun',
      receiver: {
        isSilent: true,
      },
    },
  ])('take a Show for $noted after $failure, and say which to the page', ({ failure, noted, receiver }) => {
    return Effect.gen(function* () {
      const { status, text, told } = yield* sentForm(showForm(EMPTY_FIELDS, true), receiver);

      assert.strictEqual(status, 200);
      assert.include(text, failure);
      assert.deepStrictEqual(told, ['announce nobody', noted]);
    });
  });

  it.effect('answer a choice that could not be kept as data, without its cause', () => {
    return Effect.gen(function* () {
      const { text } = yield* sentForm(openingForm(false), REFUSING);

      assert.include(text, 'OpeningNotKept');
      assert.notInclude(text, 'a disk is full');
    });
  });

  it.effect('take names with white space round them as the page does', () => {
    return Effect.gen(function* () {
      const { told } = yield* sentForm({
        fields: {
          artist: ` ${String.repeat('W', LONGEST_ARTIST_NAME)} `,
          hasOpening: 'true',
          sayAs: `  ${String.repeat('W', 64)}  `,
        },
        path: '/show/start',
      });

      assert.strictEqual(told[0], `announce ${String.repeat('W', LONGEST_ARTIST_NAME)}, said as ${String.repeat('W', 64)}`);
    });
  });

  it.effect.each<{
    readonly fields: { readonly [Name in string]: string };
    readonly name: string;
  }>([
    {
      fields: {
        artist: String.repeat('W', LONGEST_ARTIST_NAME + 1),
      },
      name: 'an artist the wall has no room for',
    },
    {
      fields: {
        artist: 'Moderat',
        sayAs: String.repeat('W', 65),
      },
      name: 'more to say than there is time for',
    },
    {
      fields: {
        artist: 'Moderat',
        sayAs: 'Модерат',
      },
      name: 'letters the voice does not read',
    },
    {
      fields: {
        sayAs: 'Mo-de-rat',
      },
      name: 'how a name is said without the name',
    },
  ])('refuse $name, which the page never sends, without saying it back', ({ fields }) => {
    return Effect.gen(function* () {
      const { status, text, told } = yield* sentForm({
        fields: {
          ...fields,
          hasOpening: 'true',
        },
        path: '/show/start',
      });

      const said = Array.filter(Record.values(fields), (value) => {
        return String.includes(text, value);
      });

      assert.strictEqual(status, 400);
      assert.deepStrictEqual(said, []);
      assert.deepStrictEqual(told, []);
    });
  });
});
