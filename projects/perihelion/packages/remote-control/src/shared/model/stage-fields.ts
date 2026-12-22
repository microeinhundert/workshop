import { Array, Function, Match, Option, pipe, Predicate, Record, Result, Schema, String } from 'effect';

import { StageFieldUnnamed } from '#src/shared/model/stage-field-failures.ts';
import type { StageField, StageValue } from '#src/shared/model/stage-field.ts';

/**
 * A command or an answer of the stage: the client's schema, whose fields say what they are (`description`), the range
 * they take (their checks) and the value the stage takes where a request leaves them out (`default`), and the schema
 * Remote Control reads and writes, whose fields have the names of the stage's C++.
 */
export interface StageStruct {
  readonly client: Schema.Top;
  readonly wire: Schema.Decoder<unknown>;
}

/**
 * The keywords of a JSON Schema node a field is read from.
 */
const NodeSchema = Schema.Struct({
  default: Schema.optionalKey(Schema.Json),
  description: Schema.optionalKey(Schema.String),
  enum: Schema.optionalKey(Schema.Array(Schema.Json)),
  items: Schema.optionalKey(Schema.JsonObject),
  maximum: Schema.optionalKey(Schema.Finite),
  maxItems: Schema.optionalKey(Schema.Finite),
  minimum: Schema.optionalKey(Schema.Finite),
  properties: Schema.optionalKey(Schema.Record(Schema.String, Schema.JsonObject)),
  propertyNames: Schema.optionalKey(Schema.JsonObject),
  type: Schema.optionalKey(Schema.String),
});

/**
 * The keywords of a JSON Schema node a field is read from.
 */
type Node = typeof NodeSchema.Type;

/**
 * One node of the client's schema beside the node of the wire's it is written as.
 */
interface Pair {
  readonly client: Node;
  readonly wire: Node;
}

/**
 * What a pair of nodes takes, or the field of the client no field of the wire has the name of.
 */
type ValueRead = Result.Result<StageValue, StageFieldUnnamed>;

/**
 * Reads what a pair of nodes takes.
 */
type ReadValue = (pair: Pair) => ValueRead;

/**
 * Reads a node of a JSON Schema document.
 */
const decodeNode = Schema.decodeUnknownOption(NodeSchema);

/**
 * A node that says nothing.
 */
const NO_NODE: Node = {};

/**
 * The node of a JSON Schema, one that says nothing where there is none.
 */
const nodeOf = (schema: Schema.Json | undefined) => {
  return Option.getOrElse(decodeNode(schema), Function.constant(NO_NODE));
};

/**
 * The node of the JSON Schema document of a schema.
 */
const documentNode = (schema: Schema.Top) => {
  const document = decodeNode(Schema.toJsonSchemaDocument(schema).schema);

  return Option.getOrElse(document, Function.constant(NO_NODE));
};

/**
 * The words a node takes.
 */
const wordsOf = (node: Node) => {
  return Array.filter(node.enum ?? [], Predicate.isString);
};

/**
 * The names of the client's colour's channels, in their order.
 */
const CHANNELS = 'blue, green, red';

/**
 * Whether a node is the client's colour, whose channels the wire writes as `R`, `G`, `B` and `A`.
 */
const isColour = (node: Node) => {
  return Array.join(Record.keys(node.properties ?? {}), ', ') === CHANNELS;
};

/**
 * The names the stage's C++ may give a field of the client: its name in Pascal case, with the `b` of a `bool` before
 * it.
 */
const wireNamesOf = (name: string) => {
  const pascal = String.capitalize(name);

  return [pascal, String.concat('b', pascal)];
};

/**
 * The name the wire's fields have for a field of the client.
 */
const requireWireName = (name: string, wire: Node) => {
  const names = Record.keys(wire.properties ?? {});

  return pipe(
    wireNamesOf(name),
    Array.findFirst((candidate) => {
      return Array.contains(names, candidate);
    }),
    Result.fromOption(() => {
      return StageFieldUnnamed.make({
        message: `The client’s field ${name} is none of the fields Remote Control takes: ${Array.join(names, ', ')}.`,
      });
    }),
  );
};

/**
 * The node a field's value is written by, and whether it sits in an object that repeats the field's name, which a node
 * that takes that one key alone is.
 */
const writtenBy = (wireName: string, wire: Node) => {
  const written = nodeOf(wire.properties?.[wireName]);
  const isRepeated = Array.contains(wordsOf(nodeOf(written.propertyNames)), wireName);

  return {
    isRepeated,
    node: isRepeated ? nodeOf(written.properties?.[wireName]) : written,
  };
};

/**
 * A value of the client as the stage writes it: a word by the wire's word at its place, any other as it is.
 */
const wireValue = (value: Schema.Json, { client, wire }: Pair): Schema.Json => {
  return pipe(
    Array.zip(wordsOf(client), wordsOf(wire)),
    Array.findFirst(([word]) => {
      return word === value;
    }),
    Option.match({
      onNone: Function.constant(value),
      onSome: ([, word]) => {
        return word;
      },
    }),
  );
};

/**
 * One field of the client by its name, its node beside the object of the wire that holds the field of its name.
 */
const requireField = (name: string, { client, wire }: Pair, readValue: ReadValue) => {
  return Result.gen(function* () {
    const wireName = yield* requireWireName(name, wire);
    const { isRepeated, node } = writtenBy(wireName, wire);

    const pair: Pair = {
      client,
      wire: node,
    };

    const field: StageField = {
      description: client.description ?? '',
      fallback: Option.map(Option.fromUndefinedOr(client.default), (value) => {
        return wireValue(value, pair);
      }),
      isRepeated,
      name,
      value: yield* readValue(pair),
      wireName,
    };

    return field;
  });
};

/**
 * The fields of two objects, each of the client's beside the wire's of its name.
 */
const requireFields = ({ client, wire }: Pair, readValue: ReadValue) => {
  return pipe(
    Record.toEntries(client.properties ?? {}),
    Array.map(([name, field]) => {
      const pair: Pair = {
        client: nodeOf(field),
        wire,
      };

      return requireField(name, pair, readValue);
    }),
    Result.all,
  );
};

/**
 * What an object takes: a colour, or its fields as a group.
 */
const requireGroup = (pair: Pair, readValue: ReadValue): ValueRead => {
  if (isColour(pair.client)) {
    return Result.succeed({
      kind: 'colour',
    });
  }

  return Result.map(requireFields(pair, readValue), (fields) => {
    return {
      fields,
      kind: 'group',
    };
  });
};

/**
 * What a list takes: its elements, and how many at most.
 */
const requireList = ({ client, wire }: Pair, readValue: ReadValue): ValueRead => {
  const element = readValue({
    client: nodeOf(client.items),
    wire: nodeOf(wire.items),
  });

  return Result.map(element, (value) => {
    return {
      element: value,
      kind: 'list',
      most: Option.fromUndefinedOr(client.maxItems),
    };
  });
};

/**
 * An end of a number's range, none where it is open: a whole number's document names the largest whole number
 * JavaScript counts exactly where its schema gives no end.
 */
const endOf = (end: number | undefined) => {
  return Option.filter(Option.fromUndefinedOr(end), (value) => {
    return Math.abs(value) !== Number.MAX_SAFE_INTEGER;
  });
};

/**
 * What a number takes: the ends of its range.
 */
const numberOf = (client: Node, isWhole: boolean): StageValue => {
  return {
    highest: endOf(client.maximum),
    isWhole,
    kind: 'number',
    lowest: endOf(client.minimum),
  };
};

/**
 * What a text takes: one of a few words where the wire names them, any text otherwise.
 */
const textOf = (wire: Node): StageValue => {
  const words = wordsOf(wire);

  if (Array.isReadonlyArrayNonEmpty(words)) {
    return {
      kind: 'words',
      words,
    };
  }

  return {
    kind: 'text',
  };
};

/**
 * What a node that holds no other takes, by the client's type.
 */
const plainValue = ({ client, wire }: Pair): StageValue => {
  return Match.value(client.type).pipe(
    Match.when('number', () => {
      return numberOf(client, false);
    }),
    Match.when('integer', () => {
      return numberOf(client, true);
    }),
    Match.when('boolean', (): StageValue => {
      return {
        kind: 'switch',
      };
    }),
    Match.orElse(() => {
      return textOf(wire);
    }),
  );
};

/**
 * What two nodes take: an object's fields, a list's elements or a plain value.
 */
const requireStageValue: ReadValue = (pair) => {
  return Match.value(pair.client.type).pipe(
    Match.when('object', () => {
      return requireGroup(pair, requireStageValue);
    }),
    Match.when('array', () => {
      return requireList(pair, requireStageValue);
    }),
    Match.orElse(() => {
      return Result.succeed(plainValue(pair));
    }),
  );
};

/**
 * The fields of a command or an answer of the stage, as its reference tells them: each with its name in the client and
 * in a request, what it is, what it takes and what the stage takes without it. They are read from the schemas the
 * client writes and reads with, so a reference made of them says what the client does. Fails with `StageFieldUnnamed`
 * where the wire has no field of a client's field's name.
 */
export const requireStageFields = ({ client, wire }: StageStruct) => {
  return requireFields(
    {
      client: documentNode(client),
      wire: documentNode(wire),
    },
    requireStageValue,
  );
};
