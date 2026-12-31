import { Array, Effect, Function, Match, Option, pipe, Predicate, Record, Schema } from 'effect';

import { LineOf } from '#tests/helpers/document-lines.ts';

/**
 * What the JSON Schema of a document says of a value, as far as the Stage's table says it too.
 */
interface DocumentPart {
  readonly allOf?: readonly DocumentPart[];
  readonly anyOf?: readonly DocumentPart[];
  readonly enum?: readonly Schema.Json[];
  readonly items?: DocumentPart;
  readonly maxComposedLength?: number;
  readonly maximum?: number;
  readonly maxItems?: number;
  readonly minimum?: number;
  readonly minItems?: number;
  readonly minLength?: number;
  readonly oneOf?: readonly DocumentPart[];
  readonly pattern?: string;
  readonly properties?: {
    readonly [name: string]: DocumentPart;
  };
  readonly required?: readonly string[];
  readonly type?: string;
}

/**
 * Parts within a part.
 */
const Parts = Schema.Array(
  // oxlint-disable-next-line house/prefer-function-constant -- the Schema is made after this, so it is read once it is asked for.
  Schema.suspend((): Schema.Codec<DocumentPart> => {
    return DocumentPart;
  }),
);

/**
 * The Schema of such a part.
 */
const DocumentPart = Schema.Struct({
  allOf: Schema.optionalKey(Parts),
  anyOf: Schema.optionalKey(Parts),
  enum: Schema.optionalKey(Schema.Array(Schema.Json)),
  items: Schema.optionalKey(Parts.value),
  maxComposedLength: Schema.optionalKey(Schema.Finite),
  maximum: Schema.optionalKey(Schema.Finite),
  maxItems: Schema.optionalKey(Schema.Finite),
  minimum: Schema.optionalKey(Schema.Finite),
  minItems: Schema.optionalKey(Schema.Finite),
  minLength: Schema.optionalKey(Schema.Finite),
  oneOf: Schema.optionalKey(Parts),
  pattern: Schema.optionalKey(Schema.String),
  properties: Schema.optionalKey(Schema.Record(Schema.String, Parts.value)),
  required: Schema.optionalKey(Schema.Array(Schema.String)),
  type: Schema.optionalKey(Schema.String),
});

/**
 * The ends of a range. The greatest safe integer is the upper one of a number without one.
 */
const rangeOf = (lowest = 0, highest = Number.MAX_SAFE_INTEGER) => {
  const isOpen = highest === Number.MAX_SAFE_INTEGER;

  return {
    highest: isOpen ? 'any' : highest,
    lowest,
  };
};

/**
 * The name of a form of a value that comes in several: its `Kind`, or how an entry of heads says what they do.
 */
const nameOfForm = ({ properties = {} }: DocumentPart) => {
  const whatHeadsDo = Record.has(properties, 'Position') ? 'Position' : 'Command';

  return pipe(
    Record.get(properties, 'Kind'),
    Option.flatMap(({ enum: kinds = [] }) => {
      return Array.head(kinds);
    }),
    Option.filter(Predicate.isString),
    Option.getOrElse(Function.constant(whatHeadsDo)),
  );
};

/**
 * What a line says of a text, by its pattern or by how many characters it has.
 */
const textLine = ({ allOf = [], pattern = 'unread' }: DocumentPart) => {
  return Option.match(Array.head(allOf), {
    onNone: () => {
      return LineOf.text(pattern);
    },
    onSome: ({ maxComposedLength, minLength }) => {
      return LineOf.written(rangeOf(minLength, maxComposedLength));
    },
  });
};

/**
 * What a line says of a value that holds no other.
 */
const leafLine = (part: DocumentPart) => {
  const { enum: words, maximum, minimum, type } = part;

  if (Predicate.isNotUndefined(words)) {
    return LineOf.words(pipe(words, Array.filter(Predicate.isString), Array.join(', ')));
  }

  return Match.value(type).pipe(
    Match.when('boolean', Function.constant(LineOf.switch)),
    Match.when('integer', () => {
      return LineOf.whole(rangeOf(minimum, maximum));
    }),
    Match.when('number', () => {
      return LineOf.number(rangeOf(minimum, maximum));
    }),
    Match.orElse(() => {
      return textLine(part);
    }),
  );
};

/**
 * The lines of a part at its path.
 */
const partLines = (part: DocumentPart, path: string): readonly string[] => {
  const { anyOf = [], items, maxItems, minItems, oneOf = [], properties, required = [] } = part;
  const forms = [...anyOf, ...oneOf];

  if (Array.isReadonlyArrayNonEmpty(forms)) {
    return Array.flatMap(forms, (form) => {
      return partLines(form, `${path}<${nameOfForm(form)}>`);
    });
  }

  if (Predicate.isNotUndefined(properties)) {
    return Array.flatMap(Record.toEntries(properties), ([name, value]) => {
      const mark = Array.contains(required, name) ? '' : '?';

      return partLines(value, `${path}.${name}${mark}`);
    });
  }

  if (Predicate.isNotUndefined(items)) {
    return [`${path}: ${LineOf.list(rangeOf(minItems, maxItems))}`, ...partLines(items, `${path}[]`)];
  }

  return [`${path}: ${leafLine(part)}`];
};

/**
 * What a Schema says of a document, a line for each value by its path. A field that may be left out has a `?`.
 */
export const readSchemaLines = Effect.fnUntraced(function* (schema: Schema.Top) {
  const part = yield* Schema.decodeEffect(DocumentPart)(Schema.toJsonSchemaDocument(schema).schema);

  return partLines(part, '');
});
