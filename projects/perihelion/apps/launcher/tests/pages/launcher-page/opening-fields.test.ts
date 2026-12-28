import { assert, describe, it } from '@effect/vitest';
import { LONGEST_ARTIST_NAME } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Option, String } from 'effect';

import { faultyField, openingQuestion } from '#src/pages/launcher-page/opening-fields.ts';

/**
 * A name as long as one may be.
 */
const LONGEST = String.repeat('W', LONGEST_ARTIST_NAME);

/**
 * What the page says is wrong with the artist, once the person has asked for the Show or before.
 */
const artistFault = (artist: string, isChecked = true) => {
  return openingQuestion(
    {
      artist,
      sayAs: '',
    },
    true,
    isChecked,
  ).artist.fault;
};

/**
 * What it says is wrong with how the name of an artist is said.
 */
const sayAsFault = (sayAs: string, isChecked = true) => {
  return openingQuestion(
    {
      artist: 'Moderat',
      sayAs,
    },
    true,
    isChecked,
  ).sayAs.fault;
};

describe('the fields of the page before a Show', () => {
  it.each([
    {
      name: 'nothing',
      value: '',
    },
    {
      name: 'white space alone',
      value: '   ',
    },
    {
      name: 'visible signs alone',
      value: '!!!',
    },
    {
      name: 'the longest name',
      value: LONGEST,
    },
    {
      name: 'the longest name with white space round it',
      value: ` ${LONGEST} `,
    },
    {
      name: 'the longest name with its accents written apart',
      value: String.repeat('e\u0301', LONGEST_ARTIST_NAME),
    },
    {
      name: 'a name in letters the voice does not read',
      value: 'Мумий Тролль',
    },
  ])('take $name as the artist', ({ value }) => {
    assert.deepStrictEqual(artistFault(value), Option.none());
  });

  it.each([
    {
      fault: 'Shorten it by 1 character.',
      name: 'one character too many',
      value: `${LONGEST}W`,
    },
    {
      fault: 'Shorten it by 2 characters.',
      name: 'two characters too many',
      value: `${LONGEST}WW`,
    },
    {
      fault: 'Type something that shows.',
      name: 'signs that show nothing',
      value: '\u200B\u200B',
    },
  ])('say what to do about an artist of $name, once the person has asked for the Show', ({ fault, value }) => {
    assert.deepStrictEqual(artistFault(value), Option.some(fault));
    assert.deepStrictEqual(artistFault(value, false), Option.none());
  });

  it.each([
    {
      name: 'nothing',
      value: '',
    },
    {
      name: 'as much as there is time for',
      value: String.repeat('W', 64),
    },
    {
      name: 'that with white space round it',
      value: ` ${String.repeat('W', 64)} `,
    },
  ])('take $name for how it is said', ({ value }) => {
    assert.deepStrictEqual(sayAsFault(value), Option.none());
  });

  it.each([
    {
      fault: 'Shorten it by 1 character.',
      name: 'more than there is time for',
      value: String.repeat('W', 65),
    },
    {
      fault: 'Use the letters A to Z.',
      name: 'a letter the voice does not read',
      value: 'Мумий',
    },
    {
      fault: 'Type letters or digits.',
      name: 'signs alone',
      value: '!!!',
    },
  ])('say what to do about $name, once the person has asked for the Show', ({ fault, value }) => {
    assert.deepStrictEqual(sayAsFault(value), Option.some(fault));
    assert.deepStrictEqual(sayAsFault(value, false), Option.none());
  });

  it.each([
    {
      artist: '\u200B',
      faulty: Option.some('artist'),
      sayAs: '\u200B',
    },
    {
      artist: 'Moderat',
      faulty: Option.some('sayAs'),
      sayAs: '\u200B',
    },
    {
      artist: 'Moderat',
      faulty: Option.none(),
      sayAs: '',
    },
    {
      artist: ' ',
      faulty: Option.none(),
      sayAs: '\u200B',
    },
  ])('hold the Show up at the first that is wrong, $faulty', ({ artist, faulty, sayAs }) => {
    assert.deepStrictEqual<Option.Option<string>>(
      faultyField({
        artist,
        sayAs,
      }),
      faulty,
    );
  });

  it('wait with how a name is said until there is one, and keep what was typed', () => {
    const { artist, sayAs } = openingQuestion(
      {
        artist: ' ',
        sayAs: 'Mo-de-rat',
      },
      true,
      true,
    );

    assert.isFalse(artist.isDisabled);
    assert.deepStrictEqual(sayAs, {
      fault: Option.none(),
      help: 'Fill in the artist first.',
      isDisabled: true,
      value: 'Mo-de-rat',
    });
  });

  it('both wait while the Opening is off', () => {
    const { artist, sayAs } = openingQuestion(
      {
        artist: '\u200B',
        sayAs: '\u200B',
      },
      false,
      true,
    );

    assert.isTrue(artist.isDisabled);
    assert.isTrue(sayAs.isDisabled);
    assert.deepStrictEqual([artist.fault, sayAs.fault], [Option.none(), Option.none()]);
  });
});
