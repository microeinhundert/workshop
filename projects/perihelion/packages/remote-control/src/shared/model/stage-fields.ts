import { Array, Function, Match, Option, pipe, Predicate, Record, Result, type Schema, String } from 'effect';

import { numberOf } from '#src/shared/model/number-value.ts';
import { type ClientNode, requireClientNode, requireClientObject, requireWireNode, requireWireObject, type WireNode } from '#src/shared/model/schema-node.ts';
import { type StageFieldFailure, StageFieldUnnamed, StageFieldUnread } from '#src/shared/model/stage-field-failures.ts';
import { type StageField, StageValue, type StageWord } from '#src/shared/model/stage-field.ts';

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
 * A field by its name in the client, with the node that says what it takes and the node it is written by.
 */
interface NamedNodes {
  readonly client: ClientNode;
  readonly name: string;
  readonly wire: WireNode;
}

/**
 * What a field takes, or why it cannot be told.
 */
type ValueRead = Result.Result<StageValue, StageFieldFailure>;

/**
 * Reads what a field takes.
 */
type ReadValue = (nodes: NamedNodes) => ValueRead;

/**
 * The names of the client's colour's channels, in their order.
 */
const CHANNELS = 'blue, green, red';

/**
 * The names of the fields of a colour's two forms, by its channels and by the preset it follows, in their order.
 */
const COLOUR_MEMBERS = `${CHANNELS}; preset`;

/**
 * The names of the fields of an object, in their order.
 */
const fieldNames = ({ properties }: ClientNode) => {
  return Array.join(Record.keys(properties), ', ');
};

/**
 * Whether a node is the client's colour by its channels, which the wire writes as `R`, `G` and `B`.
 */
const isColour = (node: ClientNode) => {
  return fieldNames(node) === CHANNELS;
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
const requireWireName = (name: string, wire: WireNode) => {
  const names = Record.keys(wire.properties);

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
 * The node of the field of a name an object holds, read as the field of the client.
 */
const requireHeldNode = (name: string, wireName: string, holder: WireNode) => {
  return requireWireNode(name, Option.getOrUndefined(Record.get(holder.properties, wireName)));
};

/**
 * The node a field's value is written by, and whether it sits in an object that repeats the field's name, which a node
 * that takes that one key alone is.
 */
const requireWritten = (name: string, wireName: string, holder: WireNode) => {
  return Result.gen(function* () {
    const written = yield* requireHeldNode(name, wireName, holder);
    const isRepeated = Array.contains(written.propertyNames.enum, wireName);

    return {
      isRepeated,
      node: isRepeated ? yield* requireHeldNode(name, wireName, written) : written,
    };
  });
};

/**
 * The words of a field, each of the client's beside the wire's at its place.
 */
const requireWords = ({ client, name, wire }: NamedNodes): Result.Result<readonly StageWord[], StageFieldUnread> => {
  const words = Array.zipWith(client.enum, wire.enum, (word, wireName) => {
    return {
      name: word,
      wireName,
    };
  });

  if (client.enum.length !== wire.enum.length) {
    return Result.fail(
      StageFieldUnread.make({
        message: `The client has ${client.enum.length} words for ${name} and the wire ${wire.enum.length}, so no reference can say which is which.`,
      }),
    );
  }

  return Result.succeed(words);
};

/**
 * A value of the client as the stage writes it: a word by the wire's, any other as it is.
 */
const wireValue = (value: Schema.Json, words: readonly StageWord[]): Schema.Json => {
  const word = Array.findFirst(words, ({ name }) => {
    return name === value;
  });

  return Option.match(word, {
    onNone: Function.constant(value),
    onSome: ({ wireName }) => {
      return wireName;
    },
  });
};

/**
 * A field of the client by its name, as its schema's document says it, with the object of the wire that holds the
 * field of its name.
 */
interface HeldNode {
  readonly holder: WireNode;
  readonly json: Schema.Json;
  readonly name: string;
}

/**
 * One field of the client.
 */
const requireField = ({ holder, json, name }: HeldNode, readValue: ReadValue) => {
  return Result.gen(function* () {
    const client = yield* requireClientNode(name, json);
    const wireName = yield* requireWireName(name, holder);
    const { isRepeated, node } = yield* requireWritten(name, wireName, holder);

    const nodes: NamedNodes = {
      client,
      name,
      wire: node,
    };

    const words = yield* requireWords(nodes);

    const field: StageField = {
      description: client.description,
      fallback: Option.map(Option.fromUndefinedOr(client.default), (value) => {
        return wireValue(value, words);
      }),
      isRepeated,
      name,
      value: yield* readValue(nodes),
      wireName,
    };

    return field;
  });
};

/**
 * The fields of two objects, each of the client's beside the wire's of its name.
 */
const requireFields = (client: ClientNode, wire: WireNode, readValue: ReadValue) => {
  return pipe(
    Record.toEntries(client.properties),
    Array.map(([name, json]) => {
      const held: HeldNode = {
        holder: wire,
        json,
        name,
      };

      return requireField(held, readValue);
    }),
    Result.all,
  );
};

/**
 * What an object takes: a colour, or its fields as a group.
 */
const requireGroup = ({ client, wire }: NamedNodes, readValue: ReadValue): ValueRead => {
  if (isColour(client)) {
    return Result.succeed(
      StageValue.Colour({
        mayFollowPreset: false,
      }),
    );
  }

  return Result.map(requireFields(client, wire, readValue), (fields) => {
    return StageValue.Group({
      fields,
    });
  });
};

/**
 * What a list takes: its elements, and how many at least and at most.
 */
const requireList = ({ client, name, wire }: NamedNodes, readValue: ReadValue): ValueRead => {
  return Result.gen(function* () {
    const element = yield* readValue({
      client: yield* requireClientNode(name, client.items),
      name,
      wire: yield* requireWireNode(name, wire.items),
    });

    return StageValue.List({
      element,
      least: Option.fromUndefinedOr(client.minItems),
      most: Option.fromUndefinedOr(client.maxItems),
    });
  });
};

/**
 * What a text takes: one of a few words where the client names them, any text otherwise.
 */
const requireText = (nodes: NamedNodes): ValueRead => {
  return Result.map(requireWords(nodes), (words) => {
    if (Array.isReadonlyArrayEmpty(words)) {
      return StageValue.Text({
        pattern: Option.fromUndefinedOr(nodes.client.pattern),
      });
    }

    return StageValue.Words({
      words,
    });
  });
};

/**
 * The failure of a field of a type its reference does not tell.
 */
const untold = ({ client, name }: NamedNodes) => {
  return StageFieldUnread.make({
    message: `The client’s field ${name} is of the type ${client.type}, which its reference does not tell.`,
  });
};

/**
 * What a channel takes: a single value, which the wire writes as a list of one, or its fields.
 */
const requireChannel = ({ name, wire }: NamedNodes, [single, programmed]: readonly [ClientNode, ClientNode], readValue: ReadValue): ValueRead => {
  return Result.gen(function* () {
    const values = yield* requireHeldNode('values', 'Values', wire);

    return StageValue.Channel({
      fields: yield* requireFields(programmed, wire, readValue),
      single: yield* readValue({
        client: single,
        name,
        wire: yield* requireWireNode(name, values.items),
      }),
    });
  });
};

/**
 * What a union takes: a colour that may follow a preset, or a channel, the two unions but a set of words a reference
 * tells. The document writes members of different JSON types, as a channel's number and object, as `anyOf` though the
 * schema takes exactly one, since no value is of both.
 */
const requireUnion = (nodes: NamedNodes, readValue: ReadValue): ValueRead => {
  return Result.gen(function* () {
    const { anyOf, oneOf } = nodes.client;

    const members = yield* Result.all(
      Array.map([...anyOf, ...oneOf], (member) => {
        return requireClientNode(nodes.name, member);
      }),
    );

    const [single, programmed] = members;

    if (members.length === 2 && Predicate.isNotUndefined(single) && Predicate.isNotUndefined(programmed) && Record.has(programmed.properties, 'values')) {
      return yield* requireChannel(nodes, [single, programmed], readValue);
    }

    if (Array.isReadonlyArrayEmpty(oneOf) || Array.join(Array.map(members, fieldNames), '; ') !== COLOUR_MEMBERS) {
      return yield* Result.fail(untold(nodes));
    }

    return StageValue.Colour({
      mayFollowPreset: true,
    });
  });
};

/**
 * What a field takes, by the type of its node.
 */
const requireStageValue: ReadValue = (nodes) => {
  const { client } = nodes;

  return Match.value(client.type).pipe(
    Match.withReturnType<ValueRead>(),
    Match.when('array', () => {
      return requireList(nodes, requireStageValue);
    }),
    Match.when('boolean', () => {
      return Result.succeed(StageValue.Switch());
    }),
    Match.when('integer', () => {
      return Result.succeed(numberOf(client, true));
    }),
    Match.when('number', () => {
      return Result.succeed(numberOf(client, false));
    }),
    Match.when('object', () => {
      return requireGroup(nodes, requireStageValue);
    }),
    Match.when('string', () => {
      return requireText(nodes);
    }),
    Match.when('union', () => {
      return requireUnion(nodes, requireStageValue);
    }),
    Match.orElse(() => {
      return Result.fail(untold(nodes));
    }),
  );
};

/**
 * The fields of a command or an answer of the stage, as its reference tells them: each with its name in the client and
 * in a request, what it is, what it takes and what the stage takes without it. They are read from the schemas the
 * client writes and reads with, so a reference made of them says what the client does: a number's range, steps and
 * whether it is whole, a list's least and most elements, and a field's words, default and description. Fails with
 * `StageFieldUnnamed` where the wire has no field of a client's field's name, and with `StageFieldUnread` where a
 * schema says something else, or is of a kind the reader does not name, rather than leave it out: a check the document
 * has (a text's length, a union other than of words, of a colour's two forms and of a channel's), one it cannot have (a
 * field's own `Schema.makeFilter`, a pattern's flags), a record, a value of any kind, a value written in another form,
 * a kind added by a later version of Effect, or a command that is no object. Two things alone pass: a check of a whole
 * struct (an index beside a bank), which the fields' descriptions tell, and a check whose `toJsonSchema` annotation
 * answers a bare `{}`, which says that it constrains nothing.
 */
export const requireStageFields = ({ client, wire }: StageStruct) => {
  return Result.gen(function* () {
    const clientNode = yield* requireClientObject(client);
    const wireNode = yield* requireWireObject(wire);

    return yield* requireFields(clientNode, wireNode, requireStageValue);
  });
};
