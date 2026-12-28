import { ArtistName, LONGEST_ARTIST_NAME } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Option, pipe, Predicate, Schema, String } from 'effect';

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
 * A field as the page shows it: what stands in it, and what is wrong with that, none where nothing is or the person has
 * not asked for the Show yet.
 */
interface FieldState {
  readonly fault: Option.Option<string>;
  readonly value: string;
}

/**
 * What the page asks before a Show: who is on stage, how that is said, and whether the Opening plays.
 */
export interface OpeningQuestion {
  readonly artist: FieldState;
  readonly isOpeningPlayed: boolean;
  readonly sayAs: FieldState;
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
 * The name in a field without the white space round it, none where nothing else stands there.
 */
export const nameIn = (value: string): Option.Option<string> => {
  return pipe(value, String.trim, Option.liftPredicate(String.isNonEmpty));
};

/**
 * What to do about a name the Stage would not take: one with more characters than fit on the wall, or without one that
 * can be seen.
 */
const faultOf = (name: string): string => {
  const excess = pipe(name, String.normalize('NFC'), String.length) - LONGEST_ARTIST_NAME;

  if (excess <= 0) {
    return 'Type something that shows.';
  }

  return `Shorten it by ${excess} ${excess === 1 ? 'character' : 'characters'}.`;
};

/**
 * What is wrong with what stands in a field, none where nothing is. An empty field is right.
 */
const faultIn = (value: string): Option.Option<string> => {
  return pipe(nameIn(value), Option.filter(Predicate.not(isTaken)), Option.map(faultOf));
};

/**
 * The first field with something wrong in it, in the order they are read, none where all of them are right.
 */
export const faultyField = (fields: OpeningFields): Option.Option<FieldName> => {
  return Array.findFirst(FIELD_NAMES, (name) => {
    return Option.isSome(faultIn(fields[name]));
  });
};

/**
 * A field with what is wrong with it, where that is to be said by now.
 */
export const fieldState = (value: string, isChecked: boolean): FieldState => {
  return {
    fault: isChecked ? faultIn(value) : Option.none(),
    value,
  };
};
