import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, Function, Option, pipe, Predicate, Schema, SchemaIssue } from 'effect';
import { CliError, Flag, Primitive } from 'effect/cli';

/**
 * What a person is asked for where the text of a flag is not of its kind, by the kind's type name.
 */
const KIND_EXPECTED = LookupTable.make({
  integer: 'a whole number',
  number: 'a number',
});

/**
 * Words a check's refusal by the `expected` annotation the check states (`0 to 1`, `a name of letters, digits, _, .
 * and - alone`). Every check a flag decodes with states one, and a text form states its own (`refusedAsForm`); a
 * check that states none keeps Effect's wording.
 */
const checkHook: SchemaIssue.CheckHook = (issue) => {
  return pipe(
    Option.fromNullishOr(issue.filter.annotations?.expected),
    Option.filter(Predicate.isString),
    Option.map((expected) => {
      return `Expected ${expected}`;
    }),
    Option.getOrUndefined,
  );
};

/**
 * The refusals of an issue, each as its sentence and the part of the value it is about.
 */
const formatRefusals = SchemaIssue.makeFormatterStandardSchemaV1({
  checkHook,
});

/**
 * One step into a value, as a Standard Schema issue names it: a key, or a segment holding one.
 */
type PathSegment =
  | PropertyKey
  | {
      readonly key: PropertyKey;
    };

/**
 * The name of one step into a value, a field's key (`red`).
 */
const partName = (segment: PathSegment) => {
  if (Predicate.isObject(segment)) {
    return globalThis.String(segment.key);
  }

  return globalThis.String(segment);
};

/**
 * One refusal as a person reads it: its sentence, with the part of the value it is about named in words after it
 * (`Expected 0 to 1 for red`), never as a path.
 */
const sentenceOf = (message: string, path: readonly PathSegment[]) => {
  if (Array.isReadonlyArrayEmpty(path)) {
    return message;
  }

  return `${message} for ${Array.join(Array.map(path, partName), ' ')}`;
};

/**
 * The sentence of the first refusal of an issue, `Expected <what>`: it starts so, whatever the check, and the command
 * line prints it as written.
 */
const refusalOf = (issue: SchemaIssue.Issue) => {
  return pipe(
    Array.head(formatRefusals(issue).issues),
    Option.map(({ message, path }) => {
      return sentenceOf(message, path ?? []);
    }),
    Option.getOrElse(Function.constant('Expected a valid value')),
  );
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
