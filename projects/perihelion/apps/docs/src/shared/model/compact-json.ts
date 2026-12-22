import { Array, Function, Match, Option, pipe, Predicate, Record, Schema, String } from 'effect';

/**
 * How long a line may be, with its indent and what stands before its value: as much as a phone shows of the page's
 * monospaced text.
 */
const LINE_WIDTH = 39;

/**
 * Writes a plain value as JSON.
 */
const encodeJson = Schema.encodeOption(Schema.fromJsonString(Schema.Json));

/**
 * A member of an object or a list: what stands before its value (`"Beams": `, nothing in a list) and the value.
 */
interface Member {
  readonly label: string;
  readonly value: Schema.Json;
}

/**
 * An object or a list: its members and the brackets they stand between.
 */
interface Container {
  readonly close: string;
  readonly members: readonly Member[];
  readonly open: string;
}

/**
 * Whether a value is a list.
 */
const isList = (value: Schema.Json): value is Schema.JsonArray => {
  return Array.isArray(value);
};

/**
 * Whether a value is an object, not a list.
 */
const isObject = (value: Schema.Json): value is Schema.JsonObject => {
  return Predicate.isObject(value) && !isList(value);
};

/**
 * A value as an object or a list, none for a plain one.
 */
const containerOf = (value: Schema.Json): Option.Option<Container> => {
  return Match.value(value).pipe(
    Match.when(isObject, (object) => {
      return {
        close: '}',
        members: Array.map(Record.toEntries(object), ([key, member]) => {
          return {
            label: `"${key}": `,
            value: member,
          };
        }),
        open: '{',
      };
    }),
    Match.when(isList, (list) => {
      return {
        close: ']',
        members: Array.map(list, (member) => {
          return {
            label: '',
            value: member,
          };
        }),
        open: '[',
      };
    }),
    Match.option,
  );
};

/**
 * Text between the brackets of an object or a list.
 */
const bracketed = ({ close, open }: Container, text: string) => {
  return pipe(open, String.concat(text), String.concat(close));
};

/**
 * A value on one line.
 */
const inlineJson = (value: Schema.Json): string => {
  return Option.match(containerOf(value), {
    onNone: () => {
      return Option.getOrElse(encodeJson(value), Function.constant(''));
    },
    onSome: (container) => {
      const texts = Array.map(container.members, (member) => {
        return String.concat(member.label, inlineJson(member.value));
      });

      return bracketed(container, Array.join(texts, ', '));
    },
  });
};

/**
 * Whether an object or a list holds one member, on whose line it opens.
 */
const holdsOne = ({ members }: Container) => {
  return Array.isReadonlyArrayEmpty(Array.drop(members, 1));
};

/**
 * Whether every member of an object or a list is a plain value.
 */
const holdsPlain = ({ members }: Container) => {
  return Array.every(members, ({ value }) => {
    return Option.isNone(containerOf(value));
  });
};

/**
 * Where a value stands: the indent of its line, and how much of that line is taken before it.
 */
interface Place {
  readonly indent: string;
  readonly taken: number;
}

/**
 * A JSON value from its place on.
 */
const jsonAt = (value: Schema.Json, { indent, taken }: Place): string => {
  const line = inlineJson(value);

  if (taken + String.length(line) < LINE_WIDTH) {
    return line;
  }

  return Option.match(containerOf(value), {
    onNone: Function.constant(line),
    onSome: (container) => {
      const isOne = holdsOne(container);
      const inner = isOne ? indent : String.concat(indent, '  ');

      const texts = Array.map(container.members, (member) => {
        return String.concat(
          member.label,
          jsonAt(member.value, {
            indent: inner,
            taken: String.length(member.label) + (isOne ? taken + 1 : String.length(inner)),
          }),
        );
      });

      if (isOne) {
        return bracketed(container, Array.join(texts, ''));
      }

      const shared = Array.join(texts, ', ');
      const isShared = holdsPlain(container) && String.length(inner) + String.length(shared) < LINE_WIDTH;

      return bracketed(container, `\n${inner}${isShared ? shared : Array.join(texts, `,\n${inner}`)}\n${indent}`);
    },
  });
};

/**
 * A JSON value as a page shows it where room is short: an object or a list on one line where it fits. A longer one
 * gives each of its members a line of its own, keeps plain ones together on one where they fit it, and opens on the
 * line of its member where it holds a single one.
 */
export const compactJson = (value: Schema.Json): string => {
  return jsonAt(value, {
    indent: '',
    taken: 0,
  });
};
