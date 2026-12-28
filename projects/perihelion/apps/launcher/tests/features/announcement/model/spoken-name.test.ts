import { assert, describe, it } from '@effect/vitest';
import { Option, pipe, String } from 'effect';

import { SpokenFault, spokenFault, spokenName } from '#src/features/announcement/model/spoken-name.ts';

/**
 * What the voice says for a name nobody corrected.
 */
const saidFor = (name: string) => {
  return spokenName({
    name,
    sayAs: Option.none(),
  });
};

describe('spokenName', () => {
  it.each([
    { name: 'Daft Punk' },
    { name: 'AC/DC' },
    { name: 'Sigur Rós' },
    { name: 'M83' },
    { name: '50 Cent' },
    { name: '311' },
    { name: 'X' },
    { name: "Guns N' Roses" },
    { name: 'St. Vincent' },
    { name: 'Jean-Michel Jarre' },
    { name: 'The Presidents of the United States of America' },
  ])('says "$name" as it is written', ({ name }) => {
    assert.deepStrictEqual(saidFor(name), Option.some(name));
  });

  it.each([
    { name: 'deadmau5', said: 'dead mouse' },
    { name: 'DEADMAU5', said: 'dead mouse' },
    { name: 'Tiësto', said: 'Tee-esto' },
    { name: 'Tiesto', said: 'Tee-esto' },
    {
      name: pipe('Tiësto', String.normalize('NFD')),
      said: 'Tee-esto',
    },
    { name: '  Björk ', said: 'Bee-york' },
    { name: '$uicideboy$', said: 'Suicide Boys' },
  ])('says the known name "$name" as "$said"', ({ name, said }) => {
    assert.deepStrictEqual(saidFor(name), Option.some(said));
  });

  it.each([
    { name: 'P!nk', said: 'Pink' },
    { name: 'Ke$ha', said: 'Kesha' },
    { name: 'Above & Beyond', said: 'Above and Beyond' },
    { name: 'Guns N’ Roses', said: "Guns N' Roses" },
    { name: 'Panic! at the Disco', said: 'Panic at the Disco' },
    { name: 'Sunn O)))', said: 'Sunn O' },
    { name: 'DJ \u{1F525} Fire', said: 'DJ Fire' },
    { name: 'Zoë', said: 'Zoe' },
    { name: 'BJÖRN', said: 'BJORN' },
    { name: 'Straße', said: 'Strasse' },
    { name: 'Æon', said: 'Aeon' },
    { name: 'ＡＢＢＡ', said: 'ABBA' },
    { name: 'One\n\tTwo', said: 'One Two' },
    { name: 'a <|c001|> b', said: 'a c001 b' },
    { name: 'Who... is there', said: 'Who. is there' },
    { name: 'Z\u0351\u0352a\u0353l\u0354g\u0355o', said: 'Zalgo' },
  ])('says "$name" as "$said", with letters and signs it knows alone', ({ name, said }) => {
    assert.deepStrictEqual(saidFor(name), Option.some(said));
  });

  it.each([
    { name: '', why: 'nothing' },
    { name: '   ', why: 'blanks' },
    { name: '!!!', why: 'signs alone' },
    { name: '$', why: 'a sign alone' },
    { name: '\u{1F525}\u{1F525}', why: 'pictures alone' },
    { name: '宇多田ヒカル', why: 'Japanese' },
    { name: 'Мумий Тролль', why: 'Russian' },
    { name: 'فيروز', why: 'Arabic' },
    { name: 'Βαγγέλης', why: 'Greek' },
    { name: 'DJ 宇多田', why: 'a name half of which it does not read' },
    {
      name: String.repeat('a', 65),
      why: 'more letters than there is time for',
    },
    {
      name: String.repeat('8', 17),
      why: 'more digits than there is time for',
    },
    {
      name: String.repeat('la ', 10_000),
      why: 'a whole text',
    },
  ])('says no name for $why', ({ name }) => {
    assert.deepStrictEqual(saidFor(name), Option.none());
  });

  it.each([
    {
      fault: Option.none(),
      name: 'Hikaru Utada',
    },
    {
      fault: Option.none(),
      name: String.repeat('a', 64),
    },
    {
      fault: Option.some(SpokenFault.cases.LetterUnknown.make({})),
      name: 'DJ 宇多田',
    },
    {
      fault: Option.some(SpokenFault.cases.NothingToSay.make({})),
      name: '!!!',
    },
    {
      fault: Option.some(
        SpokenFault.cases.TooLong.make({
          excess: 3,
        }),
      ),
      name: String.repeat('a', 67),
    },
    {
      fault: Option.some(
        SpokenFault.cases.TooLong.make({
          excess: 1,
        }),
      ),
      name: String.repeat('8', 17),
    },
  ])('finds in "$name" what keeps the voice from saying it: $fault', ({ fault, name }) => {
    assert.deepStrictEqual(spokenFault(name), fault);
  });

  it('says what the person wrote it is said as, over the list and the name', () => {
    const said = spokenName({
      name: 'deadmau5',
      sayAs: Option.some('Joel'),
    });

    assert.deepStrictEqual(said, Option.some('Joel'));
  });

  it('says a name in letters it does not read as the person wrote it', () => {
    const said = spokenName({
      name: '宇多田ヒカル',
      sayAs: Option.some('Hikaru Utada'),
    });

    assert.deepStrictEqual(said, Option.some('Hikaru Utada'));
  });

  it.each([{ sayAs: '' }, { sayAs: '  ' }, { sayAs: '???' }])('says the name where "$sayAs" is no way to say it', ({ sayAs }) => {
    const said = spokenName({
      name: 'deadmau5',
      sayAs: Option.some(sayAs),
    });

    assert.deepStrictEqual(said, Option.some('dead mouse'));
  });
});
