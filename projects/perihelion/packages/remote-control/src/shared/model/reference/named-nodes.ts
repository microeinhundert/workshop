import { Array, Function, Option, pipe, Record, Result, type Schema, String } from 'effect';

import { type ClientNode, requireClientNode, requireWireNode, takenProperties, type WireNode } from '#src/shared/model/reference/schema-node.ts';
import { type StageFieldFailure, StageFieldUnnamed, StageFieldUnread } from '#src/shared/model/reference/stage-field-failures.ts';
import type { StageField, StageValue, StageWord } from '#src/shared/model/reference/stage-field.ts';

/**
 * A field by its name in the client, with the node that says what it takes and the node it is written by.
 */
export interface NamedNodes {
  readonly client: ClientNode;
  readonly name: string;
  readonly wire: WireNode;
}

/**
 * What a field takes, or why it cannot be told.
 */
export type ValueRead = Result.Result<StageValue, StageFieldFailure>;

/**
 * Reads what a field takes.
 */
export type ReadValue = (nodes: NamedNodes) => ValueRead;

/**
 * The names the stage's C++ may give a field of the client:
 * its name in Pascal case, with the `b` of a `bool` before it.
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
export const requireHeldNode = (name: string, wireName: string, holder: WireNode) => {
  return requireWireNode(name, Option.getOrUndefined(Record.get(holder.properties, wireName)));
};

/**
 * The node a field's value is written by, and whether it sits in an object that
 * repeats the field's name, which a node that takes that one key alone is.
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
export const requireWords = ({ client, name, wire }: NamedNodes): Result.Result<readonly StageWord[], StageFieldUnread> => {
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
 * A field of the client by its name, as its schema's document says
 * it, with the object of the wire that holds the field of its name.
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
export const requireFields = (client: ClientNode, wire: WireNode, readValue: ReadValue) => {
  return pipe(
    Record.toEntries(takenProperties(client)),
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
