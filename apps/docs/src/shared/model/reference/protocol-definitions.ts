import { Array, Effect, Equal, Function, Option, Order, pipe, Predicate, Record, Result, type Schema, String, Tuple } from 'effect';

import { ProtocolDefinitionsConflict } from '#src/shared/model/reference-failures.ts';

/**
 * How a JSON Schema points at a definition of its own document: `#/$defs/<name>`.
 */
const DEFINITION_REFERENCE = '#/$defs/';

/**
 * The keys of a standalone JSON Schema that the protocol page states once instead of in every Schema: the dialect and
 * the definitions.
 */
const STANDALONE_KEYS = ['$defs', '$schema'];

/**
 * A JSON object, as the `Record` module reads one.
 */
type JsonRecord = {
  readonly [Key in string]: Schema.Json;
};

/**
 * A definition: its name and its Schema, every reference in it resolved.
 */
type Definition = readonly [name: string, schema: Schema.Json];

/**
 * The protocol's Schemas with the definitions they share: each definition once, by name, and a function that writes a
 * Schema with every part equal to a definition replaced by a reference to it.
 */
export interface SharedDefinitions {
  readonly definitions: readonly Definition[];
  readonly share: (schema: Schema.Json) => Schema.Json;
}

/**
 * No definitions.
 */
const NO_DEFINITIONS: JsonRecord = {};

/**
 * Whether a JSON value is an object, not an array.
 */
const isJsonObject = (value: Schema.Json): value is JsonRecord => {
  return Predicate.isObject(value);
};

/**
 * Whether a JSON value is an array.
 */
const isJsonArray = (value: Schema.Json): value is readonly Schema.Json[] => {
  return Array.isArray(value);
};

/**
 * The definitions a standalone JSON Schema carries in `$defs`, none when it has none.
 */
const definitionsOf = (schema: Schema.Json): JsonRecord => {
  return pipe(Option.liftPredicate(schema, isJsonObject), Option.flatMap(Record.get('$defs')), Option.filter(isJsonObject), Option.getOrElse(Function.constant(NO_DEFINITIONS)));
};

/**
 * The name a Schema object refers to with `$ref`, when it is a reference to a definition of its document.
 */
const referencedName = (object: JsonRecord): Option.Option<string> => {
  return pipe(Record.get(object, '$ref'), Option.filter(Predicate.isString), Option.filter(String.startsWith(DEFINITION_REFERENCE)), Option.map(String.slice(DEFINITION_REFERENCE.length)));
};

/**
 * Whether a key of a Schema object is the Schema's own, not one a standalone Schema carries for itself.
 */
const isOwnKey = (_value: Schema.Json, key: string) => {
  return !Array.contains(STANDALONE_KEYS, key);
};

/**
 * A Schema with every reference to its document's definitions replaced by the definition, and without the keys a
 * standalone Schema carries, so that two parts of the same shape read alike whether or not their Schemas named them.
 *
 * Effect 4.1.6 names one record differently from message to message, which is why the page resolves every reference
 * and shares parts by their shape rather than by their names. Its JSON Schema refers to every identified record
 * (`defaultReferencePolicy`, `node_modules/effect/src/internal/schema/toRepresentation.ts`), keyed by the record's AST:
 * a record that is a transformation (`encodeKeys`, `OptionFromNullOr`) is named `<identifier>Encoded` where a message
 * holds it directly, but `encodeKeys` builds a record's encoded side from `toEncoded` of each field
 * (`node_modules/effect/src/Schema.ts`, `encodeKeys`), which drops a transformed field's identifier, so the same record
 * inside an `encodeKeys` record is inlined; and two ASTs of one identifier in one message, such as a record and its
 * `toEncoded` copy, are named `<identifier>` and `<identifier>_1` (`getReference`). harness-kit's
 * `tests/shared/model/protocol-schema.test.ts` pins each case.
 */
const inlined = (definitions: JsonRecord, node: Schema.Json): Schema.Json => {
  if (isJsonArray(node)) {
    return Array.map(node, (item) => {
      return inlined(definitions, item);
    });
  }

  if (!isJsonObject(node)) {
    return node;
  }

  const target = Option.flatMap(referencedName(node), (name) => {
    return Record.get(definitions, name);
  });

  if (Option.isSome(target)) {
    return inlined(definitions, target.value);
  }

  return Record.map(Record.filter(node, isOwnKey), (value) => {
    return inlined(definitions, value);
  });
};

/**
 * Each named definition of the given standalone Schemas, every reference in it resolved.
 */
const namedDefinitions = (schemas: readonly Schema.Json[]): readonly Definition[] => {
  return Array.flatMap(schemas, (schema) => {
    const definitions = definitionsOf(schema);

    return Array.map(Record.toEntries(definitions), ([name, definition]) => {
      return Tuple.make(name, inlined(definitions, definition));
    });
  });
};

/**
 * The reference to a definition, as a Schema.
 */
const referenceTo = (name: string): Schema.Json => {
  return {
    $ref: String.concat(DEFINITION_REFERENCE, name),
  };
};

/**
 * A Schema with every part equal to a definition other than the given one replaced by a reference to it, outermost
 * first.
 */
const referencing = (definitions: readonly Definition[], except: Option.Option<string>, node: Schema.Json): Schema.Json => {
  const defined = Array.findFirst(definitions, ([name, schema]) => {
    return !Option.contains(except, name) && Equal.equals(schema, node);
  });

  if (Option.isSome(defined)) {
    return referenceTo(Tuple.get(defined.value, 0));
  }

  if (isJsonArray(node)) {
    return Array.map(node, (item) => {
      return referencing(definitions, Option.none(), item);
    });
  }

  if (!isJsonObject(node)) {
    return node;
  }

  return Record.map(node, (value) => {
    return referencing(definitions, Option.none(), value);
  });
};

/**
 * The names the given definitions give more than one distinct Schema.
 */
const conflictingNames = (named: readonly Definition[]): readonly string[] => {
  const names = Array.dedupe(Array.map(named, Tuple.get(0)));

  return Array.filter(names, (name) => {
    const schemas = Array.filterMap(named, ([other, schema]) => {
      if (other !== name) {
        return Result.failVoid;
      }

      return Result.succeed(schema);
    });

    return Predicate.isTupleOfAtLeast(Array.dedupeWith(schemas, Equal.equals), 2);
  });
};

/**
 * The definitions the given standalone JSON Schemas name, each once, and a function that writes one of them without
 * its own `$defs` and `$schema`, referring to the shared definitions instead: a definition two Schemas name alike is
 * one shape, which the page shows once. It fails when two Schemas give one name different Schemas, which one shared
 * section could not show.
 */
export const sharedDefinitions = Effect.fn('sharedDefinitions')(function* (schemas: readonly Schema.Json[]) {
  const named = namedDefinitions(schemas);
  const conflicting = conflictingNames(named);

  if (Array.isReadonlyArrayNonEmpty(conflicting)) {
    return yield* ProtocolDefinitionsConflict.make({
      message: `The protocol's JSON Schemas give these definitions different Schemas under one name, so the reference page cannot show each once: ${Array.join(conflicting, ', ')}.`,
    });
  }

  const unique = pipe(
    named,
    Array.dedupeWith(([left], [right]) => {
      return left === right;
    }),
    Array.sortWith(Tuple.get(0), Order.String),
  );

  const shared: SharedDefinitions = {
    definitions: Array.map(unique, ([name, schema]) => {
      return Tuple.make(name, referencing(unique, Option.some(name), schema));
    }),
    share: (schema) => {
      return referencing(unique, Option.none(), inlined(definitionsOf(schema), schema));
    },
  };

  return shared;
});
