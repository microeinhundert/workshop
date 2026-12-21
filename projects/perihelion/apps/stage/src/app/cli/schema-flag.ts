import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, Function, Option, pipe, Predicate, Schema, SchemaIssue } from 'effect';
import { CliError, Flag, Primitive } from 'effect/cli';
import type { StandardSchemaV1 } from 'effect/StandardSchema';

/**
 * What a person is asked for where the text of a flag is not of its kind, by the kind's type name.
 */
const KIND_EXPECTED = LookupTable.make({
  integer: 'a whole number',
  number: 'a number',
});

/**
 * The refusals of an issue, each as its sentence and the part of the value it is about, in Effect's own words: the
 * `message` a check states, else `Expected <what>` by the `expected` annotation it states (`Expected 0 to 1`,
 * `Expected a name of letters, digits, _, . and - alone`), which every check a flag decodes with states, a text form
 * its own (`refusedAsForm`).
 */
const formatRefusals = SchemaIssue.makeFormatterStandardSchemaV1();

/**
 * The name of one step into a value, a field's key (`red`): a Standard Schema issue names it by the key, or by a
 * segment holding the key.
 */
const partName = (segment: PropertyKey | StandardSchemaV1.PathSegment) => {
  if (Predicate.isObject(segment)) {
    return globalThis.String(segment.key);
  }

  return globalThis.String(segment);
};

/**
 * One refusal as a person reads it: its sentence, with the part of the value it is about named in words after it
 * (`Expected 0 to 1 for red`), never as a path.
 */
const sentenceOf = (message: string, path: readonly (PropertyKey | StandardSchemaV1.PathSegment)[]) => {
  if (Array.isReadonlyArrayEmpty(path)) {
    return message;
  }

  return `${message} for ${Array.join(Array.map(path, partName), ' ')}`;
};

/**
 * The sentence of the first refusal a Standard Schema failure reports, with the part of the value it is about. Effect's
 * formatter reports at least one refusal, each at a path of keys; the contract also allows none, which reads as
 * `Expected a valid value`, and segments that hold their key.
 */
export const firstRefusal = ({ issues }: StandardSchemaV1.FailureResult) => {
  return pipe(
    Array.head(issues),
    Option.map(({ message, path }) => {
      return sentenceOf(message, path ?? []);
    }),
    Option.getOrElse(Function.constant('Expected a valid value')),
  );
};

/**
 * The sentence of the first refusal of an issue, which the refusal's `InvalidValue` carries as `expected`. The command
 * line prints that after the flag and its text unchanged where it starts with `Expected `, and with `Expected: ` before
 * it otherwise: Effect's `Expected <what>` of a check that states `expected` reads so, as every check of the flags
 * does, while a check that states only a `message` is printed after `Expected: `. The printed-line tests of
 * `schema-flag.test.ts` pin each kind.
 */
export const refusalOf = (issue: SchemaIssue.Issue) => {
  return firstRefusal(formatRefusals(issue));
};

/**
 * The refusal of a flag's value: `InvalidValue` naming the flag and the text as the person typed it.
 */
const refused = (name: string, raw: string, expected: string) => {
  return CliError.InvalidValue.make({
    expected,
    kind: 'flag',
    option: name,
    value: raw,
  });
};

/**
 * The flag of the given name whose text the primitive reads (`Primitive.Finite`, `'dimmer'`), decoded with the schema.
 * A value it refuses fails as every refused flag does, with `InvalidValue` naming the flag and the text as typed, and
 * reads to a person as one sentence for every kind of check: `Invalid value for flag --dimmer: "2.0". Expected 0 to
 * 1`, `… Expected a number`, `… Expected 0 to 1 for red`.
 */
export const schemaFlag = <Value, Parsed>(primitive: Primitive.Primitive<Parsed>, name: string, schema: Schema.Codec<Value, Parsed>) => {
  const typeName = Primitive.getTypeName(primitive);
  const decode = Schema.decodeEffect(schema);

  return Flag.String(name).pipe(
    Flag.withMetavar(typeName),
    Flag.mapEffect((raw) => {
      return Effect.gen(function* () {
        const parsed = yield* primitive.parse(raw).pipe(
          Effect.mapError(() => {
            return refused(name, raw, `Expected ${Option.getOrElse(KIND_EXPECTED.lookup(typeName), Function.constant(typeName))}`);
          }),
        );

        return yield* decode(parsed).pipe(
          Effect.mapError((error) => {
            return refused(name, raw, refusalOf(error.issue));
          }),
        );
      });
    }),
  );
};
