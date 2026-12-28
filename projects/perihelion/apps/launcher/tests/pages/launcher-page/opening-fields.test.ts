import { assert, describe, it } from '@effect/vitest';
import { LONGEST_ARTIST_NAME } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Option, String } from 'effect';

import { faultyField, fieldState } from '#src/pages/launcher-page/opening-fields.ts';

/**
 * A name as long as one may be.
 */
const LONGEST = String.repeat('W', LONGEST_ARTIST_NAME);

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
  ])('take $name', ({ value }) => {
    assert.deepStrictEqual(fieldState(value, true), {
      fault: Option.none(),
      value,
    });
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
  ])('say what to do about $name, once the person has asked for the Show', ({ fault, value }) => {
    assert.deepStrictEqual(fieldState(value, true).fault, Option.some(fault));
    assert.deepStrictEqual(fieldState(value, false).fault, Option.none());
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
  ])('hold the Show up at the first that is wrong, $faulty', ({ artist, faulty, sayAs }) => {
    assert.deepStrictEqual<Option.Option<string>>(
      faultyField({
        artist,
        sayAs,
      }),
      faulty,
    );
  });
});
