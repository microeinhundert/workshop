import { type StageField, StageValue, wordsOf } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Equal, Option, pipe } from 'effect';

/**
 * A kind of a choice of forms: the word that names it, as a request writes it, and the fields no other kind has as it
 * has them.
 */
export interface FieldKind {
  readonly fields: readonly StageField[];
  readonly name: string;
}

/**
 * The forms a value, or each element of a list, has to choose from, none for one without a choice.
 */
const formsOf = (value: StageValue): readonly (readonly StageField[])[] => {
  if (StageValue.$is('List')(value)) {
    return formsOf(value.element);
  }

  if (StageValue.$is('Choice')(value)) {
    return value.forms;
  }

  return [];
};

/**
 * The word a field always is, none for a field that takes anything else.
 */
const onlyWord = ({ value }: StageField) => {
  return pipe(
    wordsOf(value),
    Option.liftPredicate((words) => {
      return words.length === 1;
    }),
    Option.flatMap(Array.head),
  );
};

/**
 * The fields of a form that not every form has just as it has them, the word that names it aside.
 */
const ownFields = (form: readonly StageField[], forms: readonly (readonly StageField[])[]) => {
  return Array.filter(form, (field) => {
    const isShared = Array.every(forms, Array.some(Equal.equals(field)));

    return !isShared && Option.isNone(onlyWord(field));
  });
};

/**
 * The kinds of the forms a value has to choose from, in their order, each named by the field that is one word in every
 * form; none for a choice without such a field and for a value without a choice.
 */
export const kindsOf = (value: StageValue): readonly FieldKind[] => {
  const forms = formsOf(value);

  const kinds = Array.map(forms, (form) => {
    return Option.map(Array.findFirst(form, onlyWord), ({ wireName }): FieldKind => {
      return {
        fields: ownFields(form, forms),
        name: wireName,
      };
    });
  });

  return Option.getOrElse(Option.all(kinds), Array.empty<FieldKind>);
};
