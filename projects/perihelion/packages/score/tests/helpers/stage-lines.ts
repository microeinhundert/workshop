import { Array, Effect, Function, Match, Option, pipe, Predicate, Record, String } from 'effect';

import { callsIn, type CppCall, type CppExpression, type CppTable, givenAt, givenTo, isCall, meantBy, numberIn, readCppTable, writtenAs } from '#tests/helpers/cpp-table.ts';
import { LineOf } from '#tests/helpers/document-lines.ts';

/**
 * What a line says of a part that a command takes, which the tests of its client hold to the Stage.
 */
export const COMMAND_PART = 'as a command takes it';

/**
 * Where an expression stands and how it is read.
 */
interface Place {
  /**
   * The lines of an expression, at a place.
   */
  readonly linesOf: (expression: CppExpression, place: Place) => readonly string[];
  /**
   * Its path in the document.
   */
  readonly path: string;
  /**
   * The table with the names it is read by.
   */
  readonly table: CppTable;
}

/**
 * The same place with more to its path.
 */
const below = ({ linesOf, path, table }: Place, suffix: string): Place => {
  return {
    linesOf,
    path: String.concat(path, suffix),
    table,
  };
};

/**
 * The same place with a name that means something else there.
 */
const knowing = ({ linesOf, path, table }: Place, name: string, expression: CppExpression): Place => {
  return {
    linesOf,
    path,
    table: Record.set(table, name, expression),
  };
};

/**
 * The ends of a range that a call is given from a place on. An upper end by a name is the most there is.
 */
const rangeFrom = (call: CppCall, place: number) => {
  return {
    highest: Option.getOrElse(numberIn(givenAt(call, place + 1)), Function.constant('any')),
    lowest: writtenAs(givenAt(call, place)),
  };
};

/**
 * What a line says of a form of a text, none for what is no form.
 */
const textLine = (form: string) => {
  return Match.value(form).pipe(
    Match.when('ETextForm::Digest', Function.constant(LineOf.text(String.String.raw`^[\da-f]{64}$`))),
    Match.when('ETextForm::Id', Function.constant(LineOf.text(String.String.raw`^[\da-z-]{1,64}$`))),
    Match.when('ETextForm::Name', Function.constant(LineOf.text('^[A-Za-z][A-Za-z0-9 _-]{0,31}$'))),
    Match.when(
      'ETextForm::Words',
      Function.constant(
        LineOf.written({
          highest: 255,
          lowest: 1,
        }),
      ),
    ),
    Match.option,
  );
};

/**
 * What a line says of a value that holds no other, none for a call that makes another.
 */
const leafLine = (call: CppCall) => {
  return Match.value(call.name).pipe(
    Match.when('Command', Function.constant(COMMAND_PART)),
    Match.when('FSwitch', Function.constant(LineOf.switch)),
    Match.when('Number', () => {
      return LineOf.number(rangeFrom(call, 0));
    }),
    Match.when('Whole', () => {
      return LineOf.whole(rangeFrom(call, 0));
    }),
    Match.when('Words', () => {
      return LineOf.words(pipe(givenTo(givenAt(call, 0)), Array.map(writtenAs), Array.join(', ')));
    }),
    Match.option,
    Option.orElse(() => {
      return textLine(writtenAs(givenAt(call, 0)));
    }),
  );
};

/**
 * The lines of the fields of an object. A field that is given its presence may be left out.
 */
const fieldLines = (fields: readonly CppExpression[], place: Place) => {
  return Array.flatMap(callsIn(fields), (field) => {
    const mark = Predicate.isTupleOfAtLeast(field.given, 3) ? '?' : '';

    return place.linesOf(givenAt(field, 1), below(place, `.${writtenAs(givenAt(field, 0))}${mark}`));
  });
};

/**
 * The fields of a form of a value. A Lane has those that all of them have, then those of its kind.
 */
const fieldsOf = (form: CppCall, table: CppTable) => {
  if (form.name !== 'Lane') {
    return givenTo(givenAt(form, 1));
  }

  const shared = Option.match(Record.get(table, 'Fields'), {
    onNone: Function.constant([]),
    onSome: givenTo,
  });

  return [...shared, ...givenTo(givenAt(form, 2))];
};

/**
 * The lines of a value that comes in several forms, each by its `Kind`.
 */
const formLines = (forms: readonly CppExpression[], place: Place) => {
  return Array.flatMap(callsIn(forms), (form) => {
    const kind = writtenAs(givenAt(form, 0));
    const own = knowing(below(place, `<${kind}>`), 'Clip', givenAt(form, 1));

    return [`${own.path}.Kind: ${LineOf.words(kind)}`, ...fieldLines(fieldsOf(form, place.table), own)];
  });
};

/**
 * The lines of a value the table makes by an expression of its own for each kind of entry, which that calls `Entry`.
 * One that the table does not have gives a line that no Schema has.
 */
const ownLines = (call: CppCall, place: Place) => {
  return Option.match(Record.get(place.table, call.name), {
    onNone: Function.constant([`${place.path}: unread ${call.name}`]),
    onSome: (own) => {
      return place.linesOf(own, knowing(place, 'Entry', meantBy(givenAt(call, 0), place.table)));
    },
  });
};

/**
 * The lines of a value that holds others.
 */
const nestedLines = (call: CppCall, place: Place) => {
  const first = givenAt(call, 0);

  return Match.value(call.name).pipe(
    Match.when('ByKind', () => {
      return formLines(givenTo(first), place);
    }),
    Match.when('FHeadEntry', () => {
      return [...place.linesOf(first, below(place, '<Position>')), ...place.linesOf(givenAt(call, 1), below(place, '<Command>'))];
    }),
    Match.when('Held', () => {
      return place.linesOf(first, place);
    }),
    Match.when('List', () => {
      return [`${place.path}: ${LineOf.list(rangeFrom(call, 1))}`, ...place.linesOf(first, below(place, '[]'))];
    }),
    Match.when('Object', () => {
      return fieldLines(givenTo(first), place);
    }),
    Match.orElse(() => {
      return ownLines(call, place);
    }),
  );
};

/**
 * The lines of an expression of the table.
 */
const stageLines = (expression: CppExpression, place: Place): readonly string[] => {
  const meant = meantBy(expression, place.table);

  if (!isCall(meant)) {
    return [`${place.path}: unread ${writtenAs(meant)}`];
  }

  return Option.match(leafLine(meant), {
    onNone: () => {
      return nestedLines(meant, place);
    },
    onSome: (line) => {
      return [`${place.path}: ${line}`];
    },
  });
};

/**
 * What the Stage takes of a document, a line for each value by its path, from the function
 * of `DocumentShapes.cpp` that says so. A field that may be left out has a `?`.
 */
export const readStageLines = Effect.fnUntraced(function* (name: string) {
  const table = yield* readCppTable(['Private', 'Documents', 'DocumentShapes.cpp'], name);

  return Option.match(Record.get(table, 'returned'), {
    onNone: Function.constant([]),
    onSome: (returned) => {
      return stageLines(returned, {
        linesOf: stageLines,
        path: '',
        table,
      });
    },
  });
});
