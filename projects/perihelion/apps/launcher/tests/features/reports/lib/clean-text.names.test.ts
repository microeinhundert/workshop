import { assert, describe, it } from '@effect/vitest';
import { pipe, String } from 'effect';

import { textCleaner } from '#src/features/reports/lib/clean-text.ts';
import type { PrivateNames } from '#src/features/reports/model/private-names.ts';

/**
 * A Mac that tells nothing of itself.
 */
const NAMELESS: PrivateNames = {
  computer: '',
  home: '',
  machine: '',
  person: '',
  user: '',
};

/**
 * Cleans texts of a person whose names are in ASCII but for an apostrophe, as a new Mac names itself.
 */
const clean = textCleaner({
  computer: 'Ada’s MacBook Pro',
  home: '/Users/ada',
  machine: 'Adas-MacBook-Pro.local',
  person: 'Ada Lovelace',
  user: 'ada',
});

/**
 * Cleans texts of a person of whom only the whole name is known.
 */
const cleanOf = (person: string) => {
  return textCleaner({
    ...NAMELESS,
    person,
  });
};

describe('textCleaner, of the names a Mac knows', () => {
  it.each([
    { expected: 'made by [user]', text: 'made by Ada Lovelace' },
    { expected: 'owner=[user]', text: 'owner=LOVELACE' },
    { expected: 'account [user]', text: 'account adalovelace' },
    { expected: 'file:[user]/a', text: 'file:Ada%20Lovelace/a' },
    { expected: 'path=[user]', text: 'path=Ada%2520Lovelace' },
    { expected: '[user], [user]', text: 'Lovelace, Ada' },
  ])('puts a sign for the whole name of the person and for its words in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it.each([
    { expected: 'on [machine]', text: 'on Ada’s MacBook Pro' },
    { expected: 'on [machine]', text: "on Ada's MacBook Pro" },
    { expected: 'on [machine]/a', text: 'on Ada%E2%80%99s%20MacBook%20Pro/a' },
    { expected: 'on [machine]/a', text: 'on Ada%27s%20MacBook%20Pro/a' },
    { expected: 'on [machine]', text: 'on adas-macbook-pro' },
  ])('puts a sign for the name the computer shows in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it.each([
    { expected: '[user] AirPods, [user] Disk', text: 'Adas AirPods, LOVELACES Disk' },
    { expected: "[user]’s and [user]'s Mac", text: "Ada’s and Ada's Mac" },
    { expected: '[user] was here', text: 'ada2 was here' },
    { expected: 'adapter of the Canada stage', text: 'adapter of the Canada stage' },
    { expected: 'adastra, Adasse', text: 'adastra, Adasse' },
  ])('finds a name as a word, with the s of the genitive or a number behind it, in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it('finds a name of two letters as it is written, and leaves one letter', () => {
    assert.strictEqual(cleanOf('Al E')('Al, Als Mac, al dente, AL, Alto, E = 1'), '[user], [user] Mac, al dente, AL, Alto, E = 1');
  });

  it.each([
    { expected: '请[user]来, 老[user]的Mac', person: '王小明 王', text: '请王小明来, 老王的Mac' },
    { expected: '[user]а, [user]', person: 'Иван', text: 'Ивана, ИВАН' },
    {
      expected: '[user], [user]',
      person: 'Jörg',
      text: `JÖRG, ${pipe('Jörg', String.normalize('NFD'))}`,
    },
    { expected: '[user] on [user]-Mac', person: 'Jörg', text: 'jorg on Joergs-Mac' },
    { expected: 'file:[user]/a', person: 'Jörg', text: 'file:J%C3%B6rg/a' },
    { expected: '[user]s iPhone, [user]', person: 'Zoë', text: 'Zoës iPhone, zoe' },
    { expected: '[user]', person: 'Jörg Groß', text: 'joerggross' },
  ])('finds the name "$person" however it is written in "$text"', ({ expected, person, text }) => {
    assert.strictEqual(cleanOf(person)(text), expected);
  });

  it('finds a name with signs a pattern reads as its own', () => {
    const cleanLab = cleanOf('Ada (Lab.1)');

    assert.strictEqual(cleanLab('on Ada (Lab.1)'), 'on [user]');
    assert.strictEqual(cleanLab('on Mia (Labs1)'), 'on Mia ([user])');
  });

  it.each([
    {
      expected: '19 lamps, [address], 12:34:56',
      person: 'Studio 19',
      text: '19 lamps, 192.168.1.5, 12:34:56',
    },
    {
      expected: 'lit – or not, [user]',
      person: 'Ada – Büro',
      text: 'lit – or not, Büro',
    },
  ])('leaves the numbers and signs of the name "$person" in "$text"', ({ expected, person, text }) => {
    assert.strictEqual(cleanOf(person)(text), expected);
  });

  it('takes out the whole address of a machine, though a machine or an account is called by a part of it', () => {
    const cleanNumbered = textCleaner({
      ...NAMELESS,
      machine: '192.168.1.23',
      user: '192',
    });

    assert.strictEqual(cleanNumbered('192.168.1.5 and 192.168.1.23'), '[address] and [address]');
  });

  it('leaves the numbers a machine that is called by its address begins with', () => {
    const cleanAddressed = textCleaner({
      ...NAMELESS,
      machine: '192.168.1.23',
    });

    assert.strictEqual(cleanAddressed('width 1920'), 'width 1920');
  });

  it('calls a machine that has the name of its person a machine', () => {
    const cleanNamesake = textCleaner({
      ...NAMELESS,
      machine: 'ada.local',
      user: 'ada',
    });

    assert.strictEqual(cleanNamesake('ada.local, ada'), '[machine], [machine]');
  });
});
