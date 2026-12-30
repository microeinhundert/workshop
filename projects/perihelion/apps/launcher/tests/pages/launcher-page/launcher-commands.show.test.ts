import { assert, describe, it } from '@effect/vitest';

import { showForm } from '#src/pages/launcher-page/launcher-commands.ts';

/**
 * An artist whose name an English voice gets wrong, as it may be typed.
 */
const TYPED = {
  artist: ' Sigur Rós ',
  sayAs: 'See-ur Rose',
};

describe('showForm', () => {
  it('names who is on stage where the Opening announces them', () => {
    assert.deepStrictEqual(showForm(TYPED, true), {
      fields: {
        artist: 'Sigur Rós',
        hasOpening: 'true',
        sayAs: 'See-ur Rose',
      },
      path: '/show/start',
    });
  });

  it('does not say how a name is said that is not there', () => {
    const form = showForm(
      {
        ...TYPED,
        artist: ' ',
      },
      true,
    );

    assert.deepStrictEqual(form.fields, {
      hasOpening: 'true',
    });
  });

  it('names nobody without the Opening, whatever is still typed', () => {
    assert.deepStrictEqual(showForm(TYPED, false), {
      fields: {
        hasOpening: 'false',
      },
      path: '/show/start',
    });
  });
});
