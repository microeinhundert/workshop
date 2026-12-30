import { Array, Match, Option, Predicate, Record, Result, type Schema } from 'effect';

import { type NamedNodes, type ReadValue, requireFields, requireHeldNode, requireWords, type ValueRead } from '#src/shared/model/reference/named-nodes.ts';
import { numberOf, rangeBesideOff } from '#src/shared/model/reference/number-value.ts';
import { type ClientNode, requireClientNode, requireClientObject, requireWireNode, requireWireObject, takenProperties } from '#src/shared/model/reference/schema-node.ts';
import { StageFieldUnread } from '#src/shared/model/reference/stage-field-failures.ts';
import { StageValue } from '#src/shared/model/reference/stage-field.ts';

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
 * The names of the client's colour's channels, in their order.
 */
const CHANNELS = 'blue, green, red';

/**
 * The names of the fields of a colour's two forms, by its channels and by the preset it follows, in their order.
 */
const COLOUR_MEMBERS = `${CHANNELS}; preset`;

/**
 * The names of the fields an object takes, in their order.
 */
const fieldNames = (node: ClientNode) => {
  return Array.join(Record.keys(takenProperties(node)), ', ');
};

/**
 * Whether a node is the client's colour by its channels, which the wire writes as `R`, `G` and `B`.
 */
const isColour = (node: ClientNode) => {
  return fieldNames(node) === CHANNELS;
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
      const composed = nodes.client.allOf?.[0];

      return StageValue.Text({
        least: Option.fromUndefinedOr(nodes.client.minLength ?? composed?.minLength),
        most: Option.fromUndefinedOr(nodes.client.maxLength ?? composed?.maxComposedLength),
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
 * What a choice of forms takes: the fields of each form, read beside the wire's form at its place.
 */
const requireChoice = (nodes: NamedNodes, members: readonly ClientNode[], readValue: ReadValue): ValueRead => {
  const { name, wire } = nodes;
  const written = [...wire.anyOf, ...wire.oneOf];

  const isOfObjects = Array.every(members, ({ type }) => {
    return type === 'object';
  });

  if (!isOfObjects || members.length !== written.length) {
    return Result.fail(untold(nodes));
  }

  const forms = Array.zipWith(members, written, (client, member) => {
    return Result.flatMap(requireWireNode(name, member), (form) => {
      return requireFields(client, form, readValue);
    });
  });

  return Result.map(Result.all(forms), (read) => {
    return StageValue.Choice({
      forms: read,
    });
  });
};

/**
 * What a number that may be off takes: its range, and 0 beside it.
 */
const requireOffNumber = (nodes: NamedNodes, range: Schema.JsonObject): ValueRead => {
  return Result.flatMap(requireClientNode(nodes.name, range), (client) => {
    return Match.value(client.type).pipe(
      Match.withReturnType<ValueRead>(),
      Match.when(Match.is('integer', 'number'), (type) => {
        return Result.succeed(numberOf(client, type === 'integer', true));
      }),
      Match.orElse(() => {
        return Result.fail(untold(nodes));
      }),
    );
  });
};

/**
 * What a union of objects, or of a value and an object, takes: a channel, a colour that may follow a preset, or a
 * choice of forms. The document writes some unions of which the schema takes exactly one as `anyOf`: members of
 * different JSON types, as a channel's number and object, and forms with a check of the whole struct. That a union of
 * structs takes exactly one is read from the schema itself (`untoldFields`).
 */
const requireFormed = (nodes: NamedNodes, readValue: ReadValue): ValueRead => {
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

    if (Array.join(Array.map(members, fieldNames), '; ') !== COLOUR_MEMBERS) {
      return yield* requireChoice(nodes, members, readValue);
    }

    return StageValue.Colour({
      mayFollowPreset: true,
    });
  });
};

/**
 * What a union takes: a number that may be off, or one of the unions an object is a member of.
 */
const requireUnion = (nodes: NamedNodes, readValue: ReadValue): ValueRead => {
  return Option.match(rangeBesideOff(nodes.client.anyOf), {
    onNone: () => {
      return requireFormed(nodes, readValue);
    },
    onSome: (range) => {
      return requireOffNumber(nodes, range);
    },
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
 * The fields of a command or an answer of the stage, as its reference tells them: each with its name in the
 * client and in a request, what it is, what it takes and what the stage takes without it. They are read from the
 * schemas the client writes and reads with, so a reference made of them says what the client does: a number's
 * range, steps and whether it is whole, a list's least and most elements, a text's least and most characters,
 * and a field's words, default and description. Fails with `StageFieldUnnamed` where the wire has no field of a
 * client's field's name, and with `StageFieldUnread` where a schema says something else, or is of a kind the
 * reader does not name, rather than leave it out: a check the document has (a list whose elements differ, a
 * union that is no set of words, colour, channel, choice of structs or number that may be 0 beside its range),
 * one it cannot have (a field's own `Schema.makeFilter`, a pattern's flags), a record, a value of any kind, a
 * value written in another form, a kind added by a later version of Effect, or a command that is no object. Two
 * things alone pass: a check of a whole struct (an index beside a bank), which the fields' descriptions tell,
 * and a check whose `toJsonSchema` annotation answers a bare `{}`, which says that it constrains nothing.
 */
export const requireStageFields = ({ client, wire }: StageStruct) => {
  return Result.gen(function* () {
    const clientNode = yield* requireClientObject(client);
    const wireNode = yield* requireWireObject(wire);

    return yield* requireFields(clientNode, wireNode, requireStageValue);
  });
};
