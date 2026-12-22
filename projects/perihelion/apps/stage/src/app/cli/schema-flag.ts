import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, Function, Option, Predicate, Schema, SchemaIssue } from 'effect';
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
 * its own (`refusedAsForm`). It reports at least one refusal, each at a path of the value's keys.
 */
const formatRefusals = SchemaIssue.makeFormatterStandardSchemaV1();

/**
 * One refusal as a person reads it: its sentence, with the part of the value it is about named in words after it
 * (`Expected 0 to 1 for red`), never as a path. The keys are the path's property keys, all of it as Effect's
 * formatter reports it (the Standard Schema type also allows a refusal without a path and segments that hold their key,
 * which the formatter never reports).
 */
const sentenceOf = ({ message, path = [] }: StandardSchemaV1.Issue) => {
  const keys = Array.filter(path, Predicate.isPropertyKey);

  if (Array.isReadonlyArrayEmpty(keys)) {
    return message;
  }

  const named = Array.map(keys, (key) => {
    return globalThis.String(key);
  });

  return `${message} for ${Array.join(named, ' ')}`;
};

/**
 * The sentences of the refusals of an issue, which the refusal's `InvalidValue` carries as `expected`: one, as a
 * flag's decoding stops at the first. The command line prints it after the flag and its text unchanged where it starts
 * with `Expected `, and with `Expected: ` before it otherwise: Effect's `Expected <what>` of a check that states
 * `expected` reads so, as every check of the flags does, while a check that states only a `message` is printed after
 * `Expected: `. The printed-line tests of `schema-flag.test.ts` and `schema-flag.sentence.test.ts` pin each kind.
 */
const refusalOf = (issue: SchemaIssue.Issue) => {
  return Array.join(Array.map(formatRefusals(issue).issues, sentenceOf), '; ');
};

/**
 * What a person reads where the text of a flag is not of its kind: the kind in words ({@link KIND_EXPECTED}), else the
 * primitive's own sentence.
 */
const kindRefusal = (typeName: string, problem: string) => {
  return Option.match(KIND_EXPECTED.lookup(typeName), {
    onNone: Function.constant(problem),
    onSome: (expected) => {
      return `Expected ${expected}`;
    },
  });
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
          Effect.mapError((problem) => {
            return refused(name, raw, kindRefusal(typeName, problem));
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
