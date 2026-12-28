import { ArtistName, LONGEST_ARTIST_NAME } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Function, Option, pipe, Predicate, Schema, String } from 'effect';

import { SpokenFault, spokenFault } from '#src/features/announcement/model/spoken-name.ts';

/**
 * What the person has typed about the artist of the next Show, letter for letter.
 */
export interface OpeningFields {
  readonly artist: string;
  /**
   * How the artist's name is said, empty where the voice reads it as it is written.
   */
  readonly sayAs: string;
}

/**
 * The name of a field.
 */
export type FieldName = keyof OpeningFields;

/**
 * Something for each field.
 */
type EachField<Value> = { readonly [Name in FieldName]: Value };

/**
 * A field as the page shows it: what stands in it, what helps with it, whether it can be filled in, and what is wrong
 * with it, none where nothing is or the person has not asked for the Show yet.
 */
interface FieldState {
  readonly fault: Option.Option<string>;
  readonly help: string;
  readonly isDisabled: boolean;
  readonly value: string;
}

/**
 * What the page asks before a Show: who is on stage, how that is said, and whether the Opening plays.
 */
export interface OpeningQuestion extends EachField<FieldState> {
  readonly isOpeningPlayed: boolean;
}

/**
 * Nothing typed yet.
 */
export const EMPTY_FIELDS: OpeningFields = {
  artist: '',
  sayAs: '',
};

/**
 * The fields in the order they are read.
 */
const FIELD_NAMES: readonly FieldName[] = ['artist', 'sayAs'];

/**
 * Whether the Stage takes a name.
 */
const isTaken = Schema.is(ArtistName);

/**
 * A name as it counts, for the page and for the route that takes it: without the white space round it.
 */
export const trimmedName: (typed: string) => string = String.trim;

/**
 * The name in a field, none where nothing but white space stands there.
 */
const nameIn = (typed: string): Option.Option<string> => {
  return pipe(typed, trimmedName, Option.liftPredicate(String.isNonEmpty));
};

/**
 * The names in the fields, none where a field is empty. Without an artist there is no name to say in another way.
 */
export const namesIn = ({ artist, sayAs }: OpeningFields): EachField<Option.Option<string>> => {
  const name = nameIn(artist);

  return {
    artist: name,
    sayAs: Option.flatMap(name, () => {
      return nameIn(sayAs);
    }),
  };
};

/**
 * What to do about a name that is too long.
 */
const shorten = (excess: number): string => {
  return `Shorten it by ${excess} ${excess === 1 ? 'character' : 'characters'}.`;
};

/**
 * What to do about a name the Stage would not take: one with more characters than fit on the wall, or without one that
 * can be seen.
 */
const wallWords = (name: string): string => {
  const excess = pipe(name, String.normalize('NFC'), String.length) - LONGEST_ARTIST_NAME;

  if (excess <= 0) {
    return 'Type something that shows.';
  }

  return shorten(excess);
};

/**
 * What to do about a name the voice cannot say.
 */
const voiceWords = SpokenFault.match({
  LetterUnknown: Function.constant('Use the letters A to Z.'),
  NothingToSay: Function.constant('Type letters or digits.'),
  TooLong: ({ excess }) => {
    return shorten(excess);
  },
});

/**
 * What is wrong with what stands in each field, none where nothing is. An empty field is right. The artist is checked
 * by what the LED wall can show, and how the name is said by what the voice can say.
 */
const faultsIn = (fields: OpeningFields): EachField<Option.Option<string>> => {
  const { artist, sayAs } = namesIn(fields);

  return {
    artist: pipe(artist, Option.filter(Predicate.not(isTaken)), Option.map(wallWords)),
    sayAs: pipe(sayAs, Option.flatMap(spokenFault), Option.map(voiceWords)),
  };
};

/**
 * The first field with something wrong in it, in the order they are read, none where all of them are right.
 */
export const faultyField = (fields: OpeningFields): Option.Option<FieldName> => {
  const faults = faultsIn(fields);

  return Array.findFirst(FIELD_NAMES, (name) => {
    return Option.isSome(faults[name]);
  });
};

/**
 * What the page asks before a Show, with what is wrong where that is to be said by now. Without the Opening nobody is
 * announced, so the names wait until it is on again, and what stands there matters to nobody.
 */
export const openingQuestion = (fields: OpeningFields, isOpeningPlayed: boolean, isChecked: boolean): OpeningQuestion => {
  const { artist, sayAs } = faultsIn(isChecked && isOpeningPlayed ? fields : EMPTY_FIELDS);
  const isArtistMissing = isOpeningPlayed && Option.isNone(nameIn(fields.artist));

  return {
    artist: {
      fault: artist,
      help: 'Leave it empty for an Opening without a name.',
      isDisabled: !isOpeningPlayed,
      value: fields.artist,
    },
    isOpeningPlayed,
    sayAs: {
      fault: sayAs,
      help: isArtistMissing ? 'Fill in the artist first.' : 'If the voice gets it wrong.',
      isDisabled: isArtistMissing || !isOpeningPlayed,
      value: fields.sayAs,
    },
  };
};
